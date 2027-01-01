import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  bookingMenu,
  choiceList,
  compactBranchButtonTitle,
  formatCompactAddress,
  formatConciergeFeeLine,
  isCleanWaName,
  isRepeatableAppointment,
  isResetCommand,
  isStopCommand,
  matchDateChoice,
  matchDepartmentChoice,
  matchDoctorChoice,
  nextSevenDates,
  nextWorkingDates,
  parseNameAndAge,
  relationshipForChoice,
  replyButtons,
  searchDoctorsByPartialName,
} from "./policy.mjs";
import { detectSymptomDepartment, extractBranchQrTrigger } from "../_shared/symptom_router.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const digits = (value: string | null | undefined) => (value ?? "").replace(/\D/g, "");
const textOf = (content: any) => String(content?.data?.button_reply?.id ?? content?.data?.list_reply?.id ?? content?.text ?? content?.data?.button_reply?.title ?? content?.data?.list_reply?.title ?? "").trim();
const choice = (input: string) => Number(input.match(/^\s*(\d+)/)?.[1] ?? 0) - 1;
const consentNotice="OmniRelay will use your WhatsApp identity and the details you provide to create and manage this clinic booking, send appointment updates and care reminders, and maintain the clinic-scoped patient record. Marketing messages require separate consent. Reply 1 to agree or 2 to decline.";
const addressText=(address:any)=>address&&typeof address==="object"?Object.values(address).filter(Boolean).join(", "):String(address??"");
const chamberTimeZone=(context:any)=>String(context?.location?.timezone||context?.resource?.timezone||"Asia/Kolkata");
const fullDate=(date:string,timeZone="Asia/Kolkata")=>new Intl.DateTimeFormat("en-IN",{weekday:"short",day:"numeric",month:"long",year:"numeric",timeZone}).format(new Date(`${date}T12:00:00Z`));
const fullAppointment=(startsAt:string,timeZone="Asia/Kolkata")=>new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit",hour12:true,timeZone}).format(new Date(startsAt));
const slotTime=(slot:any,timeZone="Asia/Kolkata")=>new Intl.DateTimeFormat("en-IN",{hour:"numeric",minute:"2-digit",hour12:true,timeZone}).format(new Date(slot.starts_at));
const supportedPaymentModes=["pay_at_location","deposit_online","full_online"] as const;
const paymentModeLabel=(mode:string)=>({pay_at_location:"Pay at clinic",deposit_online:"Pay deposit",full_online:"Pay now"}[mode]??mode);
const inr=(paise:number|null|undefined)=>`₹${Math.max(0,Number(paise??0))/100}`.replace(/\.0+$/,"" );
const getSiteBaseUrl=(settings:any)=>String(settings?.patient_portal_base_url||"https://synthycon.com").replace(/\/+$/,"");
const TRUSTED_INTERNAL_ORIGINS = new Set([
  "https://synthycon.com",
  "https://www.synthycon.com",
  "https://omnirelay.in",
  "https://www.omnirelay.in",
]);
function getTrustedInternalApiOrigin(): string {
  const envRaw = String(
    Deno.env.get("APP_ORIGIN") ||
      Deno.env.get("NEXT_PUBLIC_SITE_URL") ||
      Deno.env.get("SITE_URL") ||
      ""
  ).trim().replace(/\/+$/, "");
  const candidate = envRaw || "https://synthycon.com";
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return "";
    const origin = parsed.origin.replace(/\/+$/, "");
    if (TRUSTED_INTERNAL_ORIGINS.has(origin)) return origin;
    if (envRaw && candidate === origin) return origin;
    return "";
  } catch {
    return "";
  }
}
const formatCareCardUrl=(baseUrl:string,access:any)=>access?.short_code?`${baseUrl}/p/${encodeURIComponent(String(access.short_code))}`:access?.token?`${baseUrl}/patient?token=${access.token}`:"";

function formatQuickSlotTitle(startsAt: string, dateIso: string, timeZone = "Asia/Kolkata") {
  const d = new Date(startsAt);
  const timeStr = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(d);

  const todayIso = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
  const tomorrowDate = new Date(Date.now() + 86400000);
  const tomorrowIso = new Intl.DateTimeFormat("en-CA", { timeZone }).format(tomorrowDate);

  let prefix = "";
  if (dateIso === todayIso) {
    prefix = "Today";
  } else if (dateIso === tomorrowIso) {
    prefix = "Tomorrow";
  } else {
    prefix = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone }).format(d);
  }

  return `${prefix} · ${timeStr}`.slice(0, 24);
}

async function collectEarliestSlots(
  db: any,
  slug: string,
  serviceId: string,
  fallbackLocationId: string | undefined,
  resources: any[],
  assignments: any[],
  timeZone = "Asia/Kolkata",
  limit = 6,
  leadMinutes = 30
) {
  if (!resources?.length || !slug) return { slots: [], dates: [] };

  const resourceIds = resources.map((r: any) => r.id);
  const { data: rules } = await db
    .from("availability_rules")
    .select("weekday,resource_id")
    .in("resource_id", resourceIds)
    .eq("active", true);

  const activeWeekdays = new Set((rules ?? []).map((r: any) => Number(r.weekday)));
  const candidateDates = nextWorkingDates(activeWeekdays, 4, timeZone);
  if (!candidateDates.length) return { slots: [], dates: [] };

  const slotPromises: Promise<any[]>[] = [];
  for (const date of candidateDates) {
    for (const res of resources) {
      const matchingAssignments = assignments.filter((a: any) => a.resource_id === res.id);
      const locAssignments = matchingAssignments.length > 0 ? matchingAssignments : [{ location_id: fallbackLocationId, location: null }];

      for (const assign of locAssignments) {
        const locId = assign.location_id || assign.location?.id || fallbackLocationId;
        const locName = assign.location?.name || "";
        slotPromises.push(
          db.rpc("get_public_booking_slots", {
            p_slug: slug,
            p_service_id: serviceId,
            p_location_id: locId,
            p_resource_id: res.id,
            p_date: date,
          }).then((resData: any) => {
            return (resData.data ?? []).map((s: any) => ({
              ...s,
              date,
              resource_id: res.id,
              resource_name: res.name,
              location_id: locId,
              location_name: locName,
            }));
          }).catch(() => [])
        );
      }
    }
  }

  const allSlotArrays = await Promise.all(slotPromises);
  const allSlots = allSlotArrays.flat();

  const minAllowedIso = new Date(Date.now() + Math.max(0, leadMinutes) * 60_000).toISOString();
  const validFutureSlots = allSlots
    .filter((s: any) => s.starts_at >= minAllowedIso)
    .sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at));

  const uniqueSlots: any[] = [];
  const seenTimes = new Set<string>();
  for (const s of validFutureSlots) {
    const key = `${s.resource_id}_${s.starts_at}`;
    if (!seenTimes.has(key)) {
      seenTimes.add(key);
      uniqueSlots.push(s);
      if (uniqueSlots.length >= limit) break;
    }
  }

  return { slots: uniqueSlots, dates: candidateDates };
}

function constantTimeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function signInternalEdgeHeaders(
  organizationId: string,
  appointmentId: string
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = (
    Deno.env.get("WHATSAPP_APP_SECRET") ||
    Deno.env.get("META_APP_SECRET") ||
    Deno.env.get("CRON_SECRET") ||
    ""
  ).split("|")[0]?.trim();
  if (secret) {
    const ts = String(Math.floor(Date.now() / 1000));
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuf = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${ts}.${organizationId}.${appointmentId}`)
    );
    const sigHex = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    headers["x-omnirelay-notify-ts"] = ts;
    headers["x-omnirelay-notify-sig"] = sigHex;
  } else if (Deno.env.get("CRON_SECRET")) {
    headers["authorization"] = `Bearer ${Deno.env.get("CRON_SECRET")}`;
  }
  return headers;
}

function runInBackground(promise: Promise<unknown>) {
  const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (rt && typeof rt.waitUntil === "function") {
    rt.waitUntil(promise.catch(() => null));
  }
}

async function postInternalNextApi(
  _untrustedAppOrigin: string,
  path: string,
  organizationId: string,
  appointmentId: string,
  extraPayload: Record<string, unknown> = {}
) {
  const trustedOrigin = getTrustedInternalApiOrigin();
  if (!trustedOrigin || !organizationId || !appointmentId) return;
  if (!path.startsWith("/") || path.startsWith("//")) {
    console.warn(`[Concierge] Internal call blocked invalid path: ${path}`);
    return;
  }
  try {
    const headers = await signInternalEdgeHeaders(organizationId, appointmentId);
    await fetch(`${trustedOrigin}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ organizationId, appointmentId, ...extraPayload }),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.warn(`[Concierge] Internal call ${path} non-blocking error:`, err);
  }
}

Deno.serve(async (req) => {
  if (req.method === "GET") return json({ ok: true, service: "whatsapp-booking-concierge" });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();

  if (!serviceKey || !constantTimeEqual(token, serviceKey)) {
    return json({ error: "Unauthorized" }, 401);
  }
  const { message_id, dry_run, organization_id, input, patient_name } = await req.json();
  const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, { auth: { persistSession: false } });

  if (dry_run) {
    const normalized = String(input ?? "hi").toLowerCase();
    const reply = normalized === "1" ? "Choose a service from the live clinic catalogue." : normalized === "5" ? "Open the clinic's current doctor directory and brochure PDF." : normalized === "6" ? "Clinic timings and locations are shown from the current clinic setup." : normalized === "7" ? "The clinic's recorded front-desk contact is shown." : normalized === "4" && patient_name ? "Repeat your last appointment, then choose a new available date." : bookingMenu("Welcome. I can help with your clinic visit.", String(patient_name ?? ""));
    return json({ ok: true, state: normalized === "1" ? "service" : normalized === "4" && patient_name ? "repeat_confirm" : "welcome", reply });
  }

  const { data: message, error: messageError } = await db.from("messages").select("id,organization_id,conversation_id,organization_address,contact_address,content,direction,service").eq("id", message_id).single();
  if (messageError || !message || message.direction !== "incoming" || message.service !== "whatsapp") return json({ ok: true, ignored: true });
  const { data: settings } = await db.from("whatsapp_booking_settings").select("*").eq("organization_id", message.organization_id).maybeSingle();
  if (!settings?.enabled) {
    await db.from("whatsapp_concierge_dispatches").update({
      status: "processed",
      processed_at: new Date().toISOString(),
      last_error: "disabled",
      updated_at: new Date().toISOString(),
    }).eq("message_id", message.id).eq("status", "pending");
    return json({ ok: true, ignored: true, reason: "disabled" });
  }

  // Atomic deduplication guard: prevents double replies if both whatsapp-webhook
  // direct invocation and pg_net trigger fire for the same inbound message.
  const { data: existingDispatch } = await db
    .from("whatsapp_concierge_dispatches")
    .select("id,status,last_error,updated_at")
    .eq("message_id", message.id)
    .maybeSingle();

  if (existingDispatch) {
    if (existingDispatch.status === "processed") {
      return json({ ok: true, already_processed: true });
    }
    const staleThresholdIso = new Date(Date.now() - 45_000).toISOString();
    const isLockedBySibling =
      existingDispatch.last_error === "__processing__" &&
      String(existingDispatch.updated_at || "") > staleThresholdIso;
    if (isLockedBySibling) {
      return json({ ok: true, deduplicated: true });
    }
    const claimIso = new Date().toISOString();
    const { data: claimedRows } = await db
      .from("whatsapp_concierge_dispatches")
      .update({
        last_error: "__processing__",
        next_attempt_at: new Date(Date.now() + 45_000).toISOString(),
        updated_at: claimIso,
      })
      .eq("id", existingDispatch.id)
      .eq("status", "pending")
      .or(`last_error.is.null,last_error.neq.__processing__,updated_at.lt.${staleThresholdIso}`)
      .select("id");
    if (!claimedRows || claimedRows.length === 0) {
      return json({ ok: true, deduplicated: true });
    }
  }

  // Outbound Meta WhatsApp Cloud API credentials resolver
  let resolvedPhoneId = message.organization_address;
  let resolvedAccessToken: string | null = null;

  const resolveCredentials = async () => {
    if (resolvedAccessToken && resolvedPhoneId) return { phoneId: resolvedPhoneId, token: resolvedAccessToken };

    const { data: connection } = await db
      .from("channel_connections")
      .select("external_phone_number_id,status,display_address")
      .eq("organization_id", message.organization_id)
      .eq("channel", "whatsapp")
      .maybeSingle();

    if (connection?.external_phone_number_id) {
      if (!resolvedPhoneId || resolvedPhoneId === connection.display_address) {
        resolvedPhoneId = connection.external_phone_number_id;
      }
    }

    if (resolvedPhoneId) {
      try {
        const { data: vaultToken } = await db.rpc("get_whatsapp_access_token", {
          p_organization_id: message.organization_id,
          p_phone_number_id: resolvedPhoneId,
        });
        if (typeof vaultToken === "string" && vaultToken.length > 0) {
          resolvedAccessToken = vaultToken;
        }
      } catch (err) {
        console.warn("RPC get_whatsapp_access_token error:", err);
      }
    }

    if (!resolvedAccessToken) {
      let addrRow: { extra?: unknown; address?: string | null } | null = null;
      const safePhoneId = /^\d+$/.test(String(resolvedPhoneId || "")) ? String(resolvedPhoneId) : "";
      if (safePhoneId) {
        const { data: exactAddr } = await db
          .from("organizations_addresses")
          .select("extra,address")
          .eq("organization_id", message.organization_id)
          .eq("service", "whatsapp")
          .eq("address", safePhoneId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        addrRow = exactAddr;
      }
      if (!addrRow) {
        const { data: connectedAddr } = await db
          .from("organizations_addresses")
          .select("extra,address")
          .eq("organization_id", message.organization_id)
          .eq("service", "whatsapp")
          .eq("status", "connected")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        addrRow = connectedAddr;
      }

      const extra = addrRow?.extra as { access_token?: string } | null;
      resolvedAccessToken = extra?.access_token || Deno.env.get("META_SYSTEM_USER_ACCESS_TOKEN") || Deno.env.get("WHATSAPP_SYSTEM_TOKEN") || null;
      if (!resolvedPhoneId && addrRow?.address) {
        resolvedPhoneId = addrRow.address;
      }
    }

    return { phoneId: resolvedPhoneId, token: resolvedAccessToken };
  };

  const dispatchToMeta = async (messageRowId: string | undefined, bodyText: string, interactiveData: any) => {
    const { phoneId, token } = await resolveCredentials();
    if (!phoneId || !token) {
      console.error("Missing WhatsApp credentials for outbound dispatch:", { phoneId, hasToken: Boolean(token) });
      if (messageRowId) {
        await db.from("messages").update({
          status: { failed: true, failed_at: new Date().toISOString(), source: "booking_concierge", error: "Missing WhatsApp credentials" }
        }).eq("id", messageRowId);
      }
      return;
    }

    const graphVersion = Deno.env.get("WHATSAPP_CLOUD_API_VERSION") || "v24.0";
    const recipientPhone = digits(message.contact_address);

    let delivered = false;
    let metaResult: any = null;

    // 1. If interactive, attempt interactive message delivery first
    if (interactiveData) {
      try {
        const res = await fetch(`https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneId)}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: recipientPhone,
            type: "interactive",
            interactive: interactiveData,
          }),
        });
        metaResult = await res.json().catch(() => ({}));
        if (res.ok && metaResult.messages?.[0]?.id) {
          delivered = true;
        } else {
          console.warn("Interactive send failed, falling back to text:", metaResult);
        }
      } catch (err) {
        console.warn("Interactive send network error:", err);
      }
    }

    // 2. Fallback to clean plain text if interactive failed or was not provided
    if (!delivered) {
      try {
        const res = await fetch(`https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneId)}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: recipientPhone,
            type: "text",
            text: {
              preview_url: false,
              body: bodyText,
            },
          }),
        });
        metaResult = await res.json().catch(() => ({}));
        if (res.ok && metaResult.messages?.[0]?.id) {
          delivered = true;
        } else {
          console.error("Text message dispatch rejected by Meta:", metaResult);
        }
      } catch (err) {
        console.error("Text message dispatch network error:", err);
      }
    }

    const nowIso = new Date().toISOString();
    const msgUpdatePromise = messageRowId
      ? delivered
        ? db.from("messages").update({
            external_id: metaResult?.messages?.[0]?.id ?? null,
            status: {
              accepted: true,
              sent: nowIso,
              source: "booking_concierge",
              provider_response: metaResult,
            },
          }).eq("id", messageRowId)
        : db.from("messages").update({
            status: {
              failed: true,
              failed_at: nowIso,
              source: "booking_concierge",
              errors: [metaResult?.error || { message: "Meta API delivery failed" }],
            },
          }).eq("id", messageRowId)
      : Promise.resolve(null);

    const dispatchDonePromise = db.from("whatsapp_concierge_dispatches").update({
      status: "processed",
      processed_at: nowIso,
      last_error: null,
      updated_at: nowIso,
    }).eq("message_id", message.id);

    await Promise.all([msgUpdatePromise, dispatchDonePromise]);
  };

  const send = async (body: string, interactive: any = null) => {
    const queuedAt = new Date().toISOString();
    const { data: insertedMsg, error } = await db.from("messages").insert({
      organization_id: message.organization_id,
      conversation_id: message.conversation_id,
      organization_address: message.organization_address,
      contact_address: message.contact_address,
      service: "whatsapp",
      direction: "outgoing",
      content: interactive
        ? { version: "1", type: "data", kind: "interactive", text: body, data: interactive }
        : { version: "1", type: "text", kind: "text", text: body },
      status: { sending: queuedAt, source: "booking_concierge" },
      timestamp: queuedAt,
    }).select("id").single();
    if (error) console.error("Message insert error:", error);

    // Direct Meta WhatsApp Cloud API dispatch (+ concurrent message/dispatch status update)
    await dispatchToMeta(insertedMsg?.id, body, interactive);
  };

  const sendButtons = async (body: string, buttons: Array<{id:string,title:string}>, footer = "") =>
    await send(body, replyButtons(body, buttons, footer));
  const sendList = async (body: string, buttonText: string, rows: Array<{id:string,title:string,description?:string}>, sectionTitle = "Options", footer = "") =>
    await send(body, choiceList(body, buttonText, rows, sectionTitle, footer));
  const sendFlowOrButtons = async (
    body: string,
    ctaLabel: string,
    flowToken: string,
    fallbackButtons: Array<{ id: string; title: string }>,
    footer = ""
  ) => {
    const flowId = String(settings.whatsapp_flow_id || "").trim();
    const flowStatus = String(settings.whatsapp_flow_status || "").toLowerCase();
    if (flowId && flowStatus === "published") {
      const { phoneId, token: waToken } = await resolveCredentials();
      const graphVersion = Deno.env.get("WHATSAPP_CLOUD_API_VERSION") || "v24.0";
      const recipientPhone = digits(message.contact_address);
      if (phoneId && waToken) {
        const flowInteractive = {
          type: "flow",
          body: { text: body.slice(0, 1024) },
          ...(footer ? { footer: { text: footer.slice(0, 60) } } : {}),
          action: {
            name: "flow",
            parameters: {
              flow_message_version: "3",
              flow_token: flowToken,
              flow_id: flowId,
              flow_cta: ctaLabel.slice(0, 20),
              flow_action: "data_exchange",
              flow_action_payload: {
                screen: "SELECT_DOCTOR",
              },
            },
          },
        };
        try {
          const flowRes = await fetch(
            `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneId)}/messages`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${waToken}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: recipientPhone,
                type: "interactive",
                interactive: flowInteractive,
              }),
            }
          );
          const flowJson = await flowRes.json().catch(() => ({}));
          if (flowRes.ok && flowJson?.messages?.[0]?.id) {
            const nowIso = new Date().toISOString();
            await db.from("messages").insert({
              organization_id: message.organization_id,
              conversation_id: message.conversation_id,
              organization_address: message.organization_address,
              contact_address: message.contact_address,
              service: "whatsapp",
              direction: "outgoing",
              external_id: flowJson.messages[0].id,
              content: { version: "1", type: "data", kind: "interactive", text: body, data: flowInteractive },
              status: { accepted: true, sent: nowIso, source: "booking_concierge_flow", provider_response: flowJson },
              timestamp: nowIso,
            });
            try {
              await db.from("whatsapp_concierge_dispatches").update({
                status: "processed",
                processed_at: nowIso,
                last_error: null,
                updated_at: nowIso,
              }).eq("message_id", message.id);
            } catch {
              // ignore
            }
            return true;
          }
          console.warn("WhatsApp Flow CTA rejected by Meta, falling back to interactive buttons:", flowJson);
        } catch (err) {
          console.warn("WhatsApp Flow CTA network error, falling back to interactive buttons:", err);
        }
      }
    }
    await sendButtons(body, fallbackButtons, footer);
    return false;
  };

  const sendSlotPage = async (slots: any[], requestedPage = 0) => {
    const pageSize=8;
    const pageCount=Math.max(1,Math.ceil(slots.length/pageSize));
    const page=Math.min(Math.max(0,requestedPage),pageCount-1);
    const start=page*pageSize;
    const visible=slots.slice(start,start+pageSize);
    const timeZone=chamberTimeZone(context);
    const rows=visible.map((slot:any,index:number)=>({id:String(start+index+1),title:slotTime(slot,timeZone)}));
    if(page>0) rows.push({id:"slots_prev",title:"Previous times"});
    if(page<pageCount-1) rows.push({id:"slots_next",title:"More times"});
    const body=`Choose an available time for ${fullDate(context.date,timeZone)}${pageCount>1?` · page ${page+1} of ${pageCount}`:""}:\n${visible.map((slot:any,index:number)=>`${start+index+1}. ${slotTime(slot,timeZone)}`).join("\n")}`;
    await sendList(body,"Choose time",rows,"Available times",pageCount>1?"Use More/Previous to view every available slot":"Only live available times are shown");
    return page;
  };

  const sendDepartmentPage = async (
    departments: any[],
    requestedPage = 0,
    options?: { showChangeDate?: boolean; showMainMenu?: boolean; branchName?: string; dateLabel?: string }
  ) => {
    const pageSize = 6;
    const pageCount = Math.max(1, Math.ceil(departments.length / pageSize));
    const page = Math.min(Math.max(0, requestedPage), pageCount - 1);
    const start = page * pageSize;
    const visible = departments.slice(start, start + pageSize);
    const rows = visible.map((dept: any, index: number) => ({
      id: String(start + index + 1),
      title: String(dept.name).slice(0, 24),
      description: String(dept.description ?? "Clinic department").slice(0, 72),
    }));
    if (page > 0) rows.unshift({ id: "dept_prev", title: "« Previous page", description: "View previous departments" });
    if (page < pageCount - 1) rows.push({ id: "dept_next", title: "More departments »", description: `View more (${departments.length - (start + visible.length)} remaining)` });
    if (options?.showChangeDate && rows.length < 10) {
      rows.push({ id: "exp_change_date", title: "📅 Change Date", description: "Switch Today / Tomorrow / Week" });
    }
    if (options?.showMainMenu && rows.length < 10) {
      rows.push({ id: "main_menu", title: "📋 Menu / Reception", description: "Bookings, timings & help" });
    }
    const headerScope = [options?.branchName, options?.dateLabel].filter(Boolean).join(" · ");
    const body = `Choose a department${headerScope ? ` (${headerScope})` : ""}${pageCount > 1 ? ` · page ${page + 1} of ${pageCount}` : ""}:\n${visible.map((dept: any, index: number) => `${start + index + 1}. ${dept.name}`).join("\n")}`;
    await sendList(body, "Choose department", rows.slice(0, 10), "Departments", pageCount > 1 ? "Use More/Previous or reply with specialty name" : "Instant booking after doctor selection");
    return page;
  };

  const sendQuickSlots = async (resources: any[], heading: string) => {
    let { data: page } = await db.from("booking_pages").select("slug").eq("organization_id", message.organization_id).eq("active", true).maybeSingle();
    if (!page?.slug) {
      const { data: prof } = await db.from("onboarding_profiles").select("business_name").eq("organization_id", message.organization_id).maybeSingle();
      const fallbackSlug = (prof?.business_name || "clinic").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "clinic";
      const { data: createdPage } = await db.from("booking_pages").upsert({
        organization_id: message.organization_id,
        slug: fallbackSlug,
        headline: prof?.business_name || "Clinic Appointments",
        description: "Official Online & WhatsApp Booking Page",
        accent_color: "#087fb9",
        active: true,
      }, { onConflict: "organization_id" }).select("slug").single();
      page = createdPage;
    }
    context.slug = page?.slug;

    const timeZone = chamberTimeZone(context);
    const leadMins = Number(settings.express_lead_minutes ?? 30);
    const { slots: quickSlots, dates: workingDates } = await collectEarliestSlots(
      db,
      context.slug,
      context.service?.id,
      context.location?.id,
      resources,
      context.assignments ?? [],
      timeZone,
      6,
      leadMins
    );

    context.dates = workingDates;

    if (quickSlots.length > 0) {
      context.slots = quickSlots;
      context.is_quick_booking = true;
      const showDocName = resources.length > 1;
      const rows = [
        ...quickSlots.map((s: any, idx: number) => {
          let desc = "";
          if (showDocName && s.resource_name) {
            const cleanDoc = s.resource_name.replace(/^dr\.?\s*/i, "Dr. ");
            desc = s.location_name ? `${cleanDoc} · ${s.location_name}` : cleanDoc;
          } else if (s.location_name) {
            desc = s.location_name;
          } else {
            desc = context.service?.name || "Consultation";
          }
          return {
            id: `quick_slot_${idx}`,
            title: formatQuickSlotTitle(s.starts_at, s.date, timeZone),
            description: desc.slice(0, 72),
          };
        }),
        { id: "choose_custom_date", title: "Choose another date", description: "Browse all upcoming dates" },
      ];

      const body = `⚡ ${heading}:\n\n${quickSlots.map((s: any, i: number) => `${i + 1}. ${formatQuickSlotTitle(s.starts_at, s.date, timeZone)}${showDocName && s.resource_name ? ` (${s.resource_name.replace(/^dr\.?\s*/i, "Dr. ")})` : ""}`).join("\n")}\n\nTap below to pick an available time, or browse another date:`;
      await sendList(body, "Choose slot", rows, "Earliest slots", "⚡ Express booking · Live availability");
      await update("slot", context);
      return true;
    }

    return false;
  };

  const now = new Date();
  const expiry = new Date(now.getTime() + settings.session_timeout_minutes * 60_000).toISOString();
  const contactPhone = digits(message.contact_address);
  let { data: session } = await db.from("whatsapp_booking_sessions").select("*").eq("organization_id", message.organization_id).eq("conversation_id", message.conversation_id).maybeSingle();
  const recoveredExpiredSession = Boolean(session && new Date(session.expires_at) < now);
  if (!session || new Date(session.expires_at) < now) {
    const [{ data: patient }, { data: convRow }, { data: lastAppointment }] = await Promise.all([
      db.from("patient_profiles").select("id,full_name,age,phone,primary_contact_phone,identity_status").eq("organization_id", message.organization_id).or(`phone.eq.${contactPhone},primary_contact_phone.eq.${contactPhone}`).order("last_seen_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("conversations").select("name").eq("id", message.conversation_id).maybeSingle(),
      db.from("appointments").select("id,customer_name,starts_at,status,service:organization_services(id,name,duration_minutes,price_paise),location:business_locations(id,name,address,timezone),resource:booking_resources(id,name,timezone)").eq("organization_id", message.organization_id).or(`customer_phone.eq.${contactPhone},booking_contact_phone.eq.${contactPhone}`).neq("status", "cancelled").order("starts_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const waName = isCleanWaName(convRow?.name) ? String(convRow.name).trim() : null;
    const initialContext = {
      returning_patient: Boolean(patient),
      patient_profile: patient
        ? { id: patient.id, full_name: patient.full_name, age: patient.age ?? null, whatsapp_name: waName, identity_status: patient.identity_status }
        : (waName ? { id: null, full_name: null, age: null, whatsapp_name: waName, identity_status: null } : null),
      last_appointment: isRepeatableAppointment(lastAppointment) ? lastAppointment : null,
    };
    const { data } = await db.from("whatsapp_booking_sessions").upsert({ organization_id: message.organization_id, conversation_id: message.conversation_id, contact_address: message.contact_address, state: "welcome", context: initialContext, last_message_id: message.id, expires_at: expiry }, { onConflict: "organization_id,conversation_id" }).select().single();
    session = data;
  }
  const inbound = textOf(message.content);
  const lower = inbound.toLowerCase();
  let state = session.state;
  let context = session.context ?? {};
  const identityContext = () => ({ returning_patient: Boolean(context.returning_patient), patient_profile: context.patient_profile ?? null, last_appointment: context.last_appointment ?? null });

  // Flow completion submissions are already confirmed atomically inside /api/whatsapp/flow-exchange
  if (message.content?.kind === "nfm_reply") {
    await db.from("whatsapp_concierge_dispatches").update({
      status: "processed",
      processed_at: new Date().toISOString(),
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("message_id", message.id);
    return json({ ok: true, nfm_reply_acknowledged: true });
  }

  if(isStopCommand(inbound)){
    await send("You are opted out of OmniRelay WhatsApp messages for this clinic. Reply START whenever you want to reopen the booking menu. Marketing remains off unless you give separate consent.");
    await db.from("whatsapp_booking_sessions").update({state:"welcome",context:identityContext(),last_message_id:message.id,expires_at:expiry,updated_at:new Date().toISOString()}).eq("id",session.id);
    return json({ok:true,opted_out:true});
  }

  if(lower==="start"){
    const {error:startError}=await db.rpc("restore_whatsapp_care_consent",{
      p_organization_id:message.organization_id,
      p_conversation_id:message.conversation_id,
      p_session_id:session.id,
      p_source_message_id:message.id,
      p_channel_identity:message.contact_address,
    });
    if(startError){
      await send("We could not safely restore WhatsApp care messages. A clinic team member will assist you here.");
      return json({ok:false,error:startError.message});
    }
    await db.from("conversations").update({ai_paused:false,paused_at:null}).eq("id",message.conversation_id).eq("organization_id",message.organization_id);
  }

  // Handle Day+1 complaint follow-up text capture (never sends Google Review)
  if (state === "awaiting_experience_note" && inbound && !isResetCommand(inbound)) {
    const pendingExp = context.pending_experience || {};
    const lowerNote = inbound.toLowerCase();
    const detectedTags: string[] = [];
    if (/wait|delay|late|hour|queue|slow/i.test(lowerNote)) detectedTags.push("wait_time");
    if (/reception|desk|staff|nurse|rude|behavior/i.test(lowerNote)) detectedTags.push("staff_behavior");
    if (/bill|fee|charge|price|cost|upi|pay|refund/i.test(lowerNote)) detectedTags.push("billing_clarity");
    if (/clean|washroom|hygiene|room|dirty/i.test(lowerNote)) detectedTags.push("cleanliness");
    if (detectedTags.length === 0 || /doctor|dr\.?|consult|explain|listen/i.test(lowerNote)) detectedTags.push("doctor_care");

    const patientNameExp = String(context.patient_profile?.full_name || "Patient");
    const docNameExp = String(pendingExp.doctor_name || "Attending Doctor");
    const sentimentExp = pendingExp.sentiment === "neutral" ? "neutral" : "negative";
    const ratingExp = Number(pendingExp.rating || (sentimentExp === "neutral" ? 3 : 2));

    const { data: adminAgents, error: adminAgentsErr } = await db
      .from("agents")
      .select("user_id, extra")
      .eq("organization_id", message.organization_id)
      .eq("ai", false)
      .not("user_id", "is", null)
      .limit(25);
    if (adminAgentsErr) {
      console.warn("[Concierge] agents lookup error for feedback alert:", adminAgentsErr.message);
    }
    const adminRecipientIds = Array.from(
      new Set(
        (adminAgents ?? [])
          .filter((a: any) => {
            const extra = (a?.extra && typeof a.extra === "object") ? a.extra : {};
            const role = String(extra.role || "member").toLowerCase();
            const agentStatus = String(extra.status || "active").toLowerCase();
            return (role === "owner" || role === "admin") && agentStatus !== "inactive" && Boolean(a?.user_id);
          })
          .map((a: any) => String(a.user_id))
      )
    ).slice(0, 10);

    const feedbackTasks: Promise<unknown>[] = [
      (async () => {
        const { error: pfErr } = await db.from("patient_feedback").insert({
          organization_id: message.organization_id,
          appointment_id: pendingExp.appointment_id || null,
          patient_name: patientNameExp,
          patient_phone: contactPhone,
          doctor_id: pendingExp.doctor_id || null,
          doctor_name: docNameExp,
          sentiment: sentimentExp,
          rating: ratingExp,
          category_tags: detectedTags,
          follow_up_needed: true,
          action_note: inbound.slice(0, 400),
          summary: `WhatsApp Day+1 feedback (${detectedTags.join(", ")}): ${inbound.slice(0, 200)}`,
          google_review_sent: false,
          escalation_status: "open",
          channel: "whatsapp",
          care_pass_opened_at_call: Boolean(pendingExp.care_pass_opened),
        });
        if (pfErr) console.warn("[Concierge] patient_feedback insert error:", pfErr.message);
      })(),
    ];

    if (pendingExp.location_id) {
      feedbackTasks.push(
        (async () => {
          const { error: privErr } = await db.from("private_feedback").insert({
            organization_id: message.organization_id,
            location_id: pendingExp.location_id,
            rating: ratingExp,
            comment: `[WhatsApp Day+1 | ${docNameExp}] ${inbound.slice(0, 500)}`,
            customer_name: patientNameExp,
            customer_contact: contactPhone,
            resolved: false,
          });
          if (privErr) console.warn("[Concierge] private_feedback insert error:", privErr.message);
        })()
      );
    }

    if (adminRecipientIds.length > 0) {
      feedbackTasks.push(
        (async () => {
          const notifRows = adminRecipientIds.map((uid) => ({
            organization_id: message.organization_id,
            recipient_user_id: uid,
            notification_type: "serious_action",
            priority: "high",
            title: `Patient Experience Alert (${docNameExp})`,
            body: `${patientNameExp} (${contactPhone}): "${inbound.slice(0, 180)}"`,
            href: "/app/reports",
            entity_type: "patient_feedback",
            escalation_level: 2,
          }));
          const { error: notifErr } = await db.from("app_notifications").insert(notifRows);
          if (notifErr) console.warn("[Concierge] app_notifications insert error:", notifErr.message);
        })()
      );
    }

    await Promise.allSettled(feedbackTasks);

    let carePassNudge = "";
    if (!pendingExp.care_pass_opened && contactPhone.length >= 10) {
      const { data: access } = await db.rpc("create_patient_portal_session", {
        p_organization_id: message.organization_id,
        p_phone: contactPhone,
        p_conversation_id: message.conversation_id,
        p_scope: "all",
      });
      if (access?.token) {
        const baseUrl = String(settings.patient_portal_base_url ?? "").replace(/\/$/, "");
        carePassNudge = `\n\nYour permanent SynthyCon Care Pass is also available here (tap Add to Home Screen to install): ${baseUrl}/patient?token=${access.token}`;
      }
    }

    await send(`Thank you for sharing this candid feedback privately. Our clinic manager has been notified right away to look into it.${carePassNudge}`);
    await update("welcome", identityContext());
    return json({ ok: true, experience_logged: true, sentiment: sentimentExp });
  }

  // Global interceptor for Voice Booking Payment Choice buttons ("Pay Online" / "Pay at Clinic")
  const voicePayMatch = inbound.match(/^VOICE_PAY_(ONLINE|CLINIC)(?::([A-Z0-9-]+))?$/i);
  const isPlainVoicePay =
    state !== "payment" && (lower === "pay online" || lower === "pay at clinic");
  if (voicePayMatch || isPlainVoicePay) {
    const choiceMode =
      voicePayMatch?.[1]?.toUpperCase() === "ONLINE" || lower === "pay online"
        ? "online"
        : "pay_at_clinic";
    const last10Phone = contactPhone.slice(-10);
    const { data: pendingVoiceAppt } = await db
      .from("appointments")
      .select("id,starts_at,status,resource_id,location_id,service_id,customer_name,metadata,resource:booking_resources(name,timezone),location:business_locations(name,timezone),service:organization_services(name,price_paise)")
      .eq("organization_id", message.organization_id)
      .or(last10Phone.length === 10
        ? `customer_phone.ilike.%${last10Phone},booking_contact_phone.ilike.%${last10Phone}`
        : `customer_phone.eq.${contactPhone},booking_contact_phone.eq.${contactPhone}`)
      .eq("status", "payment_pending")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (pendingVoiceAppt) {
      const targetRef = voicePayMatch?.[2] || `OMNI-${String(pendingVoiceAppt.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`;
      const { data: resolved } = await db.rpc("resolve_voice_booking_choice", {
        p_booking_reference: targetRef,
        p_choice: choiceMode,
      });

      const baseUrl = String(settings.patient_portal_base_url ?? "").replace(/\/$/, "");
      if (choiceMode === "pay_at_clinic") {
        if (!resolved?.ok) {
          await send(resolved?.error || "Online payment is required for this consultation. Please tap Pay Online or contact clinic desk.");
          return json({ ok: false, error: resolved?.error });
        }
        const { data: careAccess } = await db.rpc("create_patient_portal_session", {
          p_organization_id: message.organization_id,
          p_phone: contactPhone,
          p_conversation_id: message.conversation_id,
          p_scope: "all",
        });
        const careUrlStr = formatCareCardUrl(baseUrl || "https://synthycon.com", careAccess);
        const careUrl = careUrlStr ? `\nYour Booking Card: ${careUrlStr}` : "";
        const docLabel = String((pendingVoiceAppt as any).resource?.name || "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
        const feeVal = Number((pendingVoiceAppt as any).metadata?.fee_paise ?? (pendingVoiceAppt as any).service?.price_paise ?? 0);
        const feeStr = formatConciergeFeeLine(feeVal, "pay_at_location", false);
        const timeStr = fullAppointment(pendingVoiceAppt.starts_at, chamberTimeZone(pendingVoiceAppt));
        await send(`✅ *Booking Confirmed* — ${pendingVoiceAppt.customer_name}\n${timeStr}\n${docLabel}\n\nBooking Ref: ${targetRef}\n${feeStr}${careUrl}\n\nPlease arrive 10 minutes early.`);
        await update("welcome", identityContext());
        return json({ ok: true, voice_pay_resolved: "pay_at_clinic", reference: targetRef });
      } else {
        const { data: handoff } = await db.rpc("create_voice_payment_handoff", {
          p_organization_id: message.organization_id,
          p_appointment_id: pendingVoiceAppt.id,
          p_booking_reference: targetRef,
        });
        const payUrl = `${baseUrl}/booking/pay/${encodeURIComponent(targetRef)}?handoff=${encodeURIComponent(String(handoff?.token || ""))}`;
        await send(`Complete your secure online payment for booking ${targetRef} here:\n${payUrl}\n\nOnce paid, your WhatsApp confirmation, receipt & Care Pass link will arrive automatically.`);
        await update("welcome", identityContext());
        return json({ ok: true, voice_pay_handoff: true, reference: targetRef });
      }
    }
  }

  // Global interceptor for Day+1 Interactive Experience buttons ("Great" / "Okay" / "Needs Improvement")
  const expMatch = inbound.match(/^EXP_(GREAT|OKAY|BAD)$/i);
  const expRating =
    expMatch?.[1]?.toUpperCase() === "GREAT" || lower === "great"
      ? 5
      : expMatch?.[1]?.toUpperCase() === "OKAY" || lower === "okay"
        ? 3
        : expMatch?.[1]?.toUpperCase() === "BAD" || lower === "needs improvement"
          ? 2
          : null;
  if (expRating !== null) {
    const expLast10 = contactPhone.slice(-10);
    const phoneOrFilter = expLast10.length === 10
      ? `customer_phone.ilike.%${expLast10},booking_contact_phone.ilike.%${expLast10}`
      : `customer_phone.eq.${contactPhone},booking_contact_phone.eq.${contactPhone}`;
    const profPhoneOrFilter = expLast10.length === 10
      ? `phone.ilike.%${expLast10},primary_contact_phone.ilike.%${expLast10}`
      : `phone.eq.${contactPhone},primary_contact_phone.eq.${contactPhone}`;

    const [{ data: recentAppt }, { data: patientRow }, { data: orgProfile }, { data: firstLoc }] = await Promise.all([
      db.from("appointments")
        .select("id,patient_id,resource_id,location_id,resource:booking_resources(name),location:business_locations(id,name,google_place_id,google_review_url,google_maps_url,review_cooldown_days)")
        .eq("organization_id", message.organization_id)
        .or(phoneOrFilter)
        .eq("status", "completed")
        .order("starts_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db.from("patient_profiles").select("id,full_name").eq("organization_id", message.organization_id).or(profPhoneOrFilter).limit(1).maybeSingle(),
      db.from("onboarding_profiles").select("business_name").eq("organization_id", message.organization_id).maybeSingle(),
      db.from("business_locations").select("id,google_place_id,google_review_url,google_maps_url,review_cooldown_days").eq("organization_id", message.organization_id).eq("active", true).order("created_at").limit(1).maybeSingle(),
    ]);

    const patientIdExp = patientRow?.id || (recentAppt as any)?.patient_id || null;
    const { data: openedSession } = patientIdExp
      ? await db.schema("private").from("patient_portal_sessions").select("last_accessed_at").eq("organization_id", message.organization_id).eq("patient_id", patientIdExp).not("last_accessed_at", "is", null).limit(1).maybeSingle()
      : { data: null };
    const carePassOpened = Boolean(openedSession?.last_accessed_at);
    const docId = (recentAppt as any)?.resource_id || null;
    const docName = String((recentAppt as any)?.resource?.name || "your doctor");
    const locObj = (recentAppt as any)?.location || firstLoc;
    const clinicName = orgProfile?.business_name || "our clinic";

    if (expRating === 5) {
      const cooldownDays = Number(locObj?.review_cooldown_days || 60);
      const cutoffIso = new Date(Date.now() - cooldownDays * 86400_000).toISOString();
      const { data: recentReview } = await db
        .from("review_requests")
        .select("id")
        .eq("organization_id", message.organization_id)
        .eq("customer_phone", contactPhone)
        .gte("sent_at", cutoffIso)
        .limit(1)
        .maybeSingle();

      const reviewUrl =
        locObj?.google_review_url ||
        (locObj?.google_place_id ? `https://search.google.com/local/writereview?placeid=${locObj.google_place_id}` : locObj?.google_maps_url || "");
      const canAskReview = Boolean(reviewUrl) && !recentReview;

      await db.from("patient_feedback").insert({
        organization_id: message.organization_id,
        appointment_id: recentAppt?.id || null,
        patient_name: patientRow?.full_name || "Patient",
        patient_phone: contactPhone,
        doctor_id: docId,
        doctor_name: docName,
        sentiment: "positive",
        rating: 5,
        category_tags: ["doctor_care"],
        follow_up_needed: false,
        action_note: "Tapped Great on Day+1 WhatsApp check-in",
        summary: `Positive visit experience with ${docName}`,
        google_review_sent: canAskReview,
        google_review_url: canAskReview ? reviewUrl : null,
        escalation_status: "none",
        channel: "whatsapp",
        care_pass_opened_at_call: carePassOpened,
      });

      let replyMsg = `Thank you! ${docName} and the team at ${clinicName} truly appreciate your kind feedback.`;
      if (canAskReview) {
        replyMsg += `\n\nIf you have 10 seconds, a quick Google Review helps other families find us:\n${reviewUrl}`;
      }
      if (!carePassOpened) {
        const { data: careAccess } = await db.rpc("create_patient_portal_session", {
          p_organization_id: message.organization_id,
          p_phone: contactPhone,
          p_conversation_id: message.conversation_id,
          p_scope: "all",
        });
        if (careAccess?.token) {
          const baseUrl = String(settings.patient_portal_base_url ?? "").replace(/\/$/, "");
          replyMsg += `\n\nAlso, your permanent SynthyCon Care Pass is ready — tap to save & install the app on your home screen for Rx & alarms:\n${baseUrl}/patient?token=${careAccess.token}`;
        }
      }
      await send(replyMsg);
      await update("welcome", identityContext());
      return json({ ok: true, experience_logged: true, sentiment: "positive", google_review_sent: canAskReview });
    }

    context.pending_experience = {
      appointment_id: recentAppt?.id || null,
      doctor_id: docId,
      doctor_name: docName,
      location_id: locObj?.id || null,
      rating: expRating,
      sentiment: expRating === 3 ? "neutral" : "negative",
      care_pass_opened: carePassOpened,
    };
    await send(`Thank you for being candid with us. We're sorry your visit wasn't 100% smooth — could you reply in one quick line what we can improve (wait time, reception desk, billing, or consultation)?`);
    await update("awaiting_experience_note", context);
    return json({ ok: true, awaiting_experience_note: true });
  }

  const pkgPrefixMatch = inbound.match(/^PKG_(BOOK_TOMORROW|BOOK_WEEKEND|CALLBACK):([a-z0-9_]+)$/i);
  const pkgAction = pkgPrefixMatch
    ? pkgPrefixMatch[1].toUpperCase()
    : (lower === "book tomorrow" ? "BOOK_TOMORROW" : (lower === "book weekend" ? "BOOK_WEEKEND" : null));
  if (pkgAction) {
    const pkgKey = (pkgPrefixMatch?.[2] || "master_checkup").toLowerCase();
    const pkgCatalog: Record<string, { name: string; priceInr: number; fastingNote?: string }> = {
      master_checkup: { name: "Comprehensive Master Health Checkup", priceInr: 2499 },
      cardiac: { name: "Cardiac Screening Package", priceInr: 3999 },
      child_wellness: { name: "Child Wellness & Growth Package", priceInr: 1499 },
      dental_cleaning: { name: "Comprehensive Dental Cleaning & Polishing", priceInr: 999 },
      senior_citizen: { name: "Senior Citizen Care Package", priceInr: 2999 },
    };
    const [{ data: voiceCfg }, { data: clinicProfile }, { data: defaultLoc }, { data: defaultRes }, { data: defaultSvc }] = await Promise.all([
      db.from("voice_agent_configs").select("operating_hours").eq("org_id", message.organization_id).maybeSingle(),
      db.from("onboarding_profiles").select("business_name").eq("organization_id", message.organization_id).maybeSingle(),
      db.from("business_locations").select("id,name,timezone").eq("organization_id", message.organization_id).eq("active", true).order("created_at").limit(1).maybeSingle(),
      db.from("booking_resources").select("id,name").eq("organization_id", message.organization_id).eq("active", true).limit(1).maybeSingle(),
      db.from("organization_services").select("id,name").eq("organization_id", message.organization_id).eq("active", true).limit(1).maybeSingle(),
    ]);
    const crmPackages: any[] = Array.isArray((voiceCfg as any)?.operating_hours?._persona_settings?.sales_packages)
      ? (voiceCfg as any).operating_hours._persona_settings.sales_packages
      : [];
    const matchedCrmPkg = crmPackages.find((item: any, idx: number) => {
      if (!item || !item.name) return false;
      const slug = String(item.key || item.name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || `pkg_${idx + 1}`;
      return slug === pkgKey;
    });
    const pkgInfo = matchedCrmPkg
      ? {
          name: String(matchedCrmPkg.name),
          priceInr: Number(matchedCrmPkg.price_inr) || 0,
          fastingNote: matchedCrmPkg.fasting_note ? String(matchedCrmPkg.fasting_note) : undefined,
        }
      : (pkgCatalog[pkgKey] ?? pkgCatalog.master_checkup);
    const clinicName = clinicProfile?.business_name || "the clinic";

    if (pkgAction === "CALLBACK") {
      await db.from("conversations").update({ ai_paused: true, paused_at: new Date().toISOString() }).eq("id", message.conversation_id).eq("organization_id", message.organization_id);
      await send(`Thank you! A wellness coordinator from ${clinicName} will call you back shortly regarding the ${pkgInfo.name} (₹${pkgInfo.priceInr}).`);
      await update("human", {});
      return json({ ok: true, package_callback: true, package_key: pkgKey });
    }

    // Compute 8:30 AM IST (+05:30) for tomorrow or upcoming Saturday (next weekend)
    const istOffsetMs = 5.5 * 3600 * 1000;
    const nowIst = new Date(Date.now() + istOffsetMs);
    let daysAhead = 1;
    if (pkgAction === "BOOK_WEEKEND") {
      const dow = nowIst.getUTCDay(); // 0=Sun..6=Sat
      daysAhead = dow === 6 ? 7 : ((6 - dow + 7) % 7) || 1;
    }
    const targetIst = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + daysAhead, 8, 30, 0) - istOffsetMs);
    const patientName = context.patient_profile?.full_name || context.booking_contact_name || "Valued Patient";

    if (!defaultLoc?.id || !defaultRes?.id || !defaultSvc?.id) {
      await send(`We received your request for ${pkgInfo.name}. Our team at ${clinicName} will confirm your exact morning slot shortly.`);
      await update("welcome", identityContext());
      return json({ ok: false, error: "missing_booking_defaults" });
    }

    const { data: bookRes, error: bookErr } = await db.rpc("book_express_slot", {
      p_organization_id: message.organization_id,
      p_branch_id: defaultLoc.id,
      p_resource_id: defaultRes.id,
      p_location_id: defaultLoc.id,
      p_service_id: defaultSvc.id,
      p_starts_at: targetIst.toISOString(),
      p_customer_name: patientName,
      p_customer_phone: contactPhone,
      p_customer_age: null,
      p_patient_relationship: "self",
      p_payment_mode: "pay_at_location",
      p_conversation_id: message.conversation_id,
      p_allow_fall_forward: true,
      p_source: "whatsapp",
    });

    const booked = (bookRes || {}) as {
      ok?: boolean;
      booking_reference?: string;
      starts_at?: string;
      message?: string;
    };
    if (bookErr || !booked.ok) {
      console.error("1-click package booking RPC failed:", bookErr?.message || booked.message);
      await send(
        booked.message ||
          `We received your request for ${pkgInfo.name}. Our team at ${clinicName} will confirm your exact morning slot shortly.`
      );
      await update("welcome", identityContext());
      return json({ ok: false, error: bookErr?.message || booked.message || "pkg_booking_failed" });
    }

    const pkgRef = String(booked.booking_reference || `PKG-${crypto.randomUUID().slice(0, 6).toUpperCase()}`);
    const bookedStartIso = String(booked.starts_at || targetIst.toISOString());
    const slotLabel = fullAppointment(bookedStartIso, String(defaultLoc?.timezone || "Asia/Kolkata"));
    const prepNoteLine = pkgInfo.fastingNote || "Please arrive 10 minutes early for your appointment.";
    await sendButtons(
      `✅ *Package Slot Confirmed* — ${patientName}\n*${pkgInfo.name}* (${pkgInfo.priceInr}/-)\n${slotLabel}\n\nBooking Ref: ${pkgRef}\n\nNote: ${prepNoteLine}`,
      [
        { id: "main_menu", title: "Main menu" },
        { id: "9", title: "Speak to team" },
      ],
      "Reply MENU anytime to manage bookings"
    );
    await update("welcome", identityContext());
    return json({ ok: true, one_click_package_booked: true, package_key: pkgKey, reference: pkgRef });
  }

  if (lower === "accept" || lower === "decline") {
    const { data: waitlistResponse, error: waitlistError } = await db.rpc("respond_waitlist_offer", {
      p_organization_id: message.organization_id,
      p_patient_phone: message.contact_address,
      p_action: lower,
    });
    if (waitlistError) {
      await send("We could not process that waitlist response. A clinic team member will assist you.");
      return json({ ok: false, error: waitlistError.message });
    }
    if (waitlistResponse?.handled) {
      await send(waitlistResponse.reply);
      await db.from("whatsapp_booking_sessions").update({ state: "welcome", context: {}, last_message_id: message.id, expires_at: expiry, updated_at: new Date().toISOString() }).eq("id", session.id);
      return json({ ok: true, waitlist: waitlistResponse });
    }
  }

  const reset = isResetCommand(inbound);
  if (reset) { state = "welcome"; context = { returning_patient: Boolean(context.returning_patient), patient_profile: context.patient_profile ?? null, last_appointment: context.last_appointment ?? null }; }

  const update = async (nextState: string, nextContext = context) => {
    await db.from("whatsapp_booking_sessions").update({ state: nextState, context: nextContext, last_message_id: message.id, expires_at: expiry, updated_at: new Date().toISOString() }).eq("id", session.id);
  };

  const getConsultationFee = async (resId?: string, locId?: string, srvId?: string) => {
    const resourceId = resId || context.resource?.id;
    const locationId = locId || context.location?.id;
    const serviceId = srvId || context.service?.id;

    let fee = Number(context.service?.price_paise ?? 0);
    if (resourceId) {
      const { data: assigns } = await db.from("provider_location_assignments")
        .select("id")
        .eq("organization_id", message.organization_id)
        .eq("resource_id", resourceId)
        .eq("active", true)
        .filter("location_id", locationId ? "eq" : "is", locationId ? locationId : null);

      const assignIds = (assigns ?? []).map((row: any) => row.id);
      if (assignIds.length > 0) {
        let q = db.from("provider_location_services")
          .select("price_paise,deposit_paise,allowed_payment_modes")
          .eq("organization_id", message.organization_id)
          .in("assignment_id", assignIds)
          .eq("active", true);

        if (serviceId && serviceId !== "default") {
          q = q.eq("service_id", serviceId);
        }

        const { data: pls } = await q.order("price_paise", { ascending: false }).limit(1).maybeSingle();
        if (pls?.price_paise && pls.price_paise > 0) {
          fee = pls.price_paise;
        }
      } else {
        const { data: anyAssigns } = await db.from("provider_location_assignments")
          .select("id")
          .eq("organization_id", message.organization_id)
          .eq("resource_id", resourceId)
          .eq("active", true);
        const anyIds = (anyAssigns ?? []).map((row: any) => row.id);
        if (anyIds.length > 0) {
          const { data: anyPls } = await db.from("provider_location_services")
            .select("price_paise")
            .eq("organization_id", message.organization_id)
            .in("assignment_id", anyIds)
            .eq("active", true)
            .gt("price_paise", 0)
            .limit(1)
            .maybeSingle();
          if (anyPls?.price_paise) fee = anyPls.price_paise;
        }
      }
    }
    return fee;
  };

  const finishBooking = async (selectedPaymentMode: string) => {
    context.payment_mode=selectedPaymentMode;
    if(selectedPaymentMode==="deposit_online"||selectedPaymentMode==="full_online"){
      const baseUrl=String(settings.patient_portal_base_url??"").replace(/\/$/,"");
      const { data: bookRes, error: bookErr } = await db.rpc("book_express_slot", {
        p_organization_id: message.organization_id,
        p_branch_id: context.campus_location?.id || null,
        p_resource_id: context.resource.id,
        p_location_id: context.location.id,
        p_service_id: context.service.id,
        p_starts_at: context.slot.starts_at,
        p_customer_name: context.patient_name,
        p_customer_phone: context.patient_phone,
        p_customer_age: typeof context.patient_age === "number" ? context.patient_age : null,
        p_patient_relationship: context.patient_relationship || "self",
        p_payment_mode: selectedPaymentMode,
        p_conversation_id: message.conversation_id,
        p_allow_fall_forward: true,
        p_source: "whatsapp",
      });
      if (!bookErr && bookRes?.ok) {
        let payUrl = `${baseUrl}/booking/pay/${encodeURIComponent(bookRes.booking_reference)}?token=${encodeURIComponent(bookRes.manage_token)}`;
        const internalApiOrigin = getTrustedInternalApiOrigin();
        if (internalApiOrigin) try {
          const linkApi = await fetch(`${internalApiOrigin}/api/payments/whatsapp-link`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${serviceKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              organization_id: message.organization_id,
              booking_reference: bookRes.booking_reference,
              manage_token: bookRes.manage_token,
              amount_paise: bookRes.amount_paise,
              customer_name: context.patient_name,
              customer_phone: context.patient_phone,
              doctor_name: bookRes.doctor_name || context.resource?.name,
              payment_mode: selectedPaymentMode,
            }),
            signal: AbortSignal.timeout(10000),
          });
          if (linkApi.ok) {
            const linkJson = await linkApi.json().catch(() => null);
            if (linkJson?.paymentUrl) payUrl = linkJson.paymentUrl;
          }
        } catch {
          // fallback cleanly to pre-authenticated booking/pay URL
        }
        const docLabel = String(bookRes.doctor_name || context.resource?.name || "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
        const timeStr = fullAppointment(bookRes.starts_at, String(bookRes.timezone || chamberTimeZone(context)));
        const branchLine = bookRes.branch_name ? `\nBranch: ${bookRes.branch_name}` : "";
        const compactAddr = formatCompactAddress(bookRes.branch_address);
        const addrLine = compactAddr ? `\nAddress: ${compactAddr}` : "";
        const mapsLine = bookRes.google_maps_url && bookRes.branch_id ? `\nGoogle Directions: ${getSiteBaseUrl(settings)}/m/${bookRes.branch_id}` : "";
        const holdAmtRs = Math.max(0, Math.round(Number(bookRes.amount_paise ?? 0) / 100));
        await send(
          `⏳ *Slot Reserved for 15 Mins* — ${context.patient_name}\n${timeStr}\n${docLabel}${branchLine}${addrLine}${mapsLine}\n\nRef: ${bookRes.booking_reference}\nAmount: ${holdAmtRs}/-\n\nTap below to complete ${paymentModeLabel(selectedPaymentMode).toLowerCase()}:\n${payUrl}\n\nConfirmation card & Care Pass will arrive right here once paid.`
        );
        await update("welcome", identityContext());
        return json({ ok: true, payment_link_sent: true, reference: bookRes.booking_reference, payment_mode: selectedPaymentMode });
      }
      if (bookRes && !bookRes.ok && bookRes.message) {
        await send(`${bookRes.message} Reply MENU anytime.`);
        await update("welcome", identityContext());
        return json({ ok: false, error: bookRes.error_code });
      }
      const checkout=new URL(`${baseUrl}/book/${context.slug}`);
      checkout.searchParams.set("source","whatsapp");checkout.searchParams.set("service",context.service.id);
      checkout.searchParams.set("location",context.location.id);checkout.searchParams.set("provider",context.resource.id);
      checkout.searchParams.set("date",context.date);checkout.searchParams.set("slot",context.slot.starts_at);
      checkout.searchParams.set("payment",selectedPaymentMode);
      const {data:handoff,error:handoffError}=await db.rpc("create_whatsapp_booking_handoff",{p_organization_id:message.organization_id,p_session_id:session.id,p_conversation_id:message.conversation_id,p_source_message_id:context.consent_source_message_id,p_consent_evidence_id:context.consent_evidence_id,p_context:context});
      if(handoffError||!handoff?.token){await send("We could not create the secure payment handoff. A clinic team member will assist you.");return json({ok:false,error:handoffError?.message});}
      checkout.searchParams.set("handoff",handoff.token);
      await send(`Your time is available. Complete the secure ${paymentModeLabel(selectedPaymentMode).toLowerCase()} here:\n${checkout.toString()}\n\nAvailability is checked again when you confirm. This link contains no medical information.`);
      await update("welcome",identityContext());return json({ok:true,payment_handoff:true,payment_mode:selectedPaymentMode});
    }
    if(selectedPaymentMode!=="pay_at_location"){
      await send("Please choose one of the clinic's available payment options.");
      return json({ok:true,invalid_payment_mode:true});
    }
    if (settings.confirmation_mode === "manual") {
      const {error:requestError}=await db.from("whatsapp_booking_requests").insert({ organization_id:message.organization_id,session_id:session.id,conversation_id:message.conversation_id,patient_name:context.patient_name,patient_phone:context.patient_phone,service_id:context.service.id,location_id:context.location.id,resource_id:context.resource.id,starts_at:context.slot.starts_at,status:"pending_approval",booking_consent_evidence_id:context.consent_evidence_id });
      if(requestError){await send("We could not place this request safely. A clinic team member will assist you here.");return json({ok:false,error:requestError.message});}
      await send("Your pay-at-clinic booking request was sent to the clinic. You will receive confirmation after the doctor or assistant approves it.");
    } else if (context.is_quick_booking && context.slot?.starts_at && context.resource?.id && context.location?.id && context.service?.id) {
      const baseUrlCare = String(settings.patient_portal_base_url ?? "").replace(/\/$/, "");
      const { data: bookRes, error: bookErr } = await db.rpc("book_express_slot", {
        p_organization_id: message.organization_id,
        p_branch_id: context.campus_location?.id || null,
        p_resource_id: context.resource.id,
        p_location_id: context.location.id,
        p_service_id: context.service.id,
        p_starts_at: context.slot.starts_at,
        p_customer_name: context.patient_name,
        p_customer_phone: context.patient_phone || contactPhone,
        p_customer_age: typeof context.patient_age === "number" ? context.patient_age : null,
        p_patient_relationship: context.patient_relationship || "self",
        p_payment_mode: "pay_at_location",
        p_conversation_id: message.conversation_id,
        p_allow_fall_forward: true,
        p_source: "whatsapp",
      });
      if (bookErr || !bookRes?.ok) {
        if (bookErr) console.error("[Concierge] book_express_slot RPC error:", bookErr);
        if (bookRes?.message) {
          await send(`${bookRes.message}\n\nReply MENU anytime to start over.`);
          await update("welcome", identityContext());
          return json({ ok: false, error: bookRes.error_code || "express_book_failed" });
        }
        await send("We could not lock that slot right now. Reply MENU to choose another date.");
        await update("welcome", identityContext());
        return json({ ok: false, error: bookErr?.message || "express_book_failed" });
      }
      const doc = String(bookRes.doctor_name || context.resource?.name || "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
      const dept = context.department?.name ? ` · ${context.department.name}` : "";
      const timeStr = fullAppointment(bookRes.starts_at, String(bookRes.timezone || chamberTimeZone(context)));
      const ref = bookRes.booking_reference;
      const ageTag = typeof context.patient_age === "number" ? ` (${context.patient_age} yrs)` : "";
      const feePaise = Number(bookRes.fee_paise ?? context.fee_paise ?? 0);
      const feeStr = `\n${formatConciergeFeeLine(feePaise, "pay_at_location", false)}`;
      const tokenLine = bookRes.token_number ? `\nOPD Token: #${bookRes.token_number}` : "";
      const branchLine = bookRes.branch_name ? `\nBranch: ${bookRes.branch_name}` : "";
      const compactAddr = formatCompactAddress(bookRes.branch_address);
      const addrLine = compactAddr ? `\nAddress: ${compactAddr}` : "";
      const siteOrigin = getSiteBaseUrl(settings);
      const mapsLine = bookRes.google_maps_url && bookRes.branch_id ? `\nGoogle Directions: ${siteOrigin}/m/${bookRes.branch_id}` : "";
      const careUrl = bookRes.care_pass_short_code
        ? `${siteOrigin}/p/${encodeURIComponent(String(bookRes.care_pass_short_code))}`
        : bookRes.care_pass_token
          ? `${baseUrlCare || siteOrigin}/patient?token=${bookRes.care_pass_token}`
          : "";
      const carePassLine = careUrl ? `\nYour Booking Card: ${careUrl}` : "";
      const fallFwdNote = bookRes.fell_forward ? "\n_(Earlier slot was just taken — assigned the very next available slot automatically.)_" : "";

      await sendButtons(
        `✅ *Booking Confirmed* — ${context.patient_name}${ageTag}\n${timeStr}${tokenLine}\n${doc}${dept}${branchLine}${addrLine}${mapsLine}\n\nBooking Ref: ${ref}${feeStr}${fallFwdNote}${carePassLine}\n\nPlease arrive 10 minutes early.`,
        [
          { id: "1", title: "Reschedule" },
          { id: "2", title: "Cancel booking" },
          { id: "3", title: "Main menu" },
        ],
        "Reply 1, 2, or MENU anytime"
      );
      if (bookRes.appointment_id) {
        runInBackground(
          postInternalNextApi(
            siteOrigin,
            "/api/appointments/notify-booking",
            message.organization_id,
            String(bookRes.appointment_id),
            { action: "confirmed" }
          )
        );
      }

      context.managed_appointment = {
        id: bookRes.appointment_id,
        starts_at: bookRes.starts_at,
        service_id: context.service.id,
        location_id: context.location?.id,
        resource_id: context.resource.id,
        service: context.service,
        location: context.location,
        resource: context.resource,
      };
      await update("manage_booking_action", context);
      return json({ ok: true, booking_confirmed: true, express: true, reference: ref, payment_mode: selectedPaymentMode });
    } else {
      const {data:handoff,error:handoffError}=await db.rpc("create_whatsapp_booking_handoff",{p_organization_id:message.organization_id,p_session_id:session.id,p_conversation_id:message.conversation_id,p_source_message_id:context.consent_source_message_id,p_consent_evidence_id:context.consent_evidence_id,p_context:context});
      if(handoffError||!handoff?.token){await send("We could not secure this booking. A clinic team member will assist you.");return json({ok:false,error:handoffError?.message});}
      const { data: appointment, error } = await db.rpc("create_whatsapp_handoff_appointment", { p_handoff_token:handoff.token,p_slug:context.slug,p_resource_id:context.resource.id,p_location_id:context.location.id,p_service_id:context.service.id,p_customer_name:context.patient_name,p_customer_phone:context.patient_phone,p_customer_email:"",p_starts_at:context.slot.starts_at,p_booking_contact_name:context.booking_contact_name,p_booking_contact_phone:context.booking_contact_phone,p_patient_relationship:context.patient_relationship,p_patient_date_of_birth:null,p_notes:"WhatsApp Booking Concierge",p_intake:{care_communications_consent:true,marketing_consent:false} });
      if (error) {
        console.error("[Concierge] create_whatsapp_handoff_appointment failed:", error);
        await send("We could not lock that slot right now. Reply MENU to choose another time.");
        await update("welcome",identityContext());
        return json({ok:false,error:error.message});
      }
      let finalAppointment = appointment;
      let {error:completeError}=await db.rpc("complete_whatsapp_booking_handoff_v2",{p_handoff_token:handoff.token,p_booking_reference:finalAppointment.booking_reference,p_manage_token:finalAppointment.manage_token,p_send_confirmation:false});
      if(completeError){
        const {data:recovered,error:recoveryError}=await db.rpc("create_whatsapp_handoff_appointment",{p_handoff_token:handoff.token,p_slug:context.slug,p_resource_id:context.resource.id,p_location_id:context.location.id,p_service_id:context.service.id,p_customer_name:context.patient_name,p_customer_phone:context.patient_phone,p_customer_email:"",p_starts_at:context.slot.starts_at,p_booking_contact_name:context.booking_contact_name,p_booking_contact_phone:context.booking_contact_phone,p_patient_relationship:context.patient_relationship,p_patient_date_of_birth:null,p_notes:"WhatsApp Booking Concierge",p_intake:{care_communications_consent:true,marketing_consent:false}});
        if(recoveryError||!recovered){await send("The appointment was created, but confirmation needs staff review.");return json({ok:false,error:recoveryError?.message??completeError.message});}
        finalAppointment = recovered;
        ({error:completeError}=await db.rpc("complete_whatsapp_booking_handoff_v2",{p_handoff_token:handoff.token,p_booking_reference:finalAppointment.booking_reference,p_manage_token:finalAppointment.manage_token,p_send_confirmation:false}));
        if(completeError){await send("The appointment is safe, but confirmation needs staff review.");return json({ok:false,error:completeError.message});}
      }

      const doc = String(context.resource?.name ?? "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
      const dept = context.department?.name ? ` · ${context.department.name}` : "";
      const timeStr = fullAppointment(context.slot.starts_at, chamberTimeZone(context));
      const finalApptId = finalAppointment?.appointment_id ?? finalAppointment?.id ?? null;
      const ref = finalAppointment.booking_reference;
      const feePaise = context.fee_paise ?? (await getConsultationFee(context.resource?.id, context.location?.id, context.service?.id));
      const feeStr = `\n${formatConciergeFeeLine(feePaise, "pay_at_location", false)}`;

      // Resolve Google Maps Location + address from selected campus or clinic branch
      let campusLoc: any = context.campus_location || null;
      if (!campusLoc?.google_maps_url && !campusLoc?.google_review_url) {
        const { data: locRows } = await db
          .from("business_locations")
          .select("id,name,location_type,address,google_maps_url,google_review_url")
          .eq("organization_id", message.organization_id)
          .eq("active", true)
          .order("created_at", { ascending: true })
          .limit(10);
        const rows = locRows ?? [];
        campusLoc =
          rows.find((r: any) => r.id === context.campus_location?.id) ||
          rows.find((r: any) => r.id === context.location?.id && (r.google_maps_url || r.google_review_url)) ||
          rows.find((r: any) => r.location_type !== "chamber" && (r.google_maps_url || r.google_review_url)) ||
          rows.find((r: any) => r.location_type !== "chamber") ||
          campusLoc;
      }
      const siteOrigin = getSiteBaseUrl(settings);
      const branchTitle = campusLoc?.name ? `\nBranch: ${campusLoc.name}` : "";
      const branchAddrStr = formatCompactAddress(campusLoc?.address);
      const addrLine = branchAddrStr ? `\nAddress: ${branchAddrStr}` : "";
      const mapsUrl = String(campusLoc?.google_maps_url || campusLoc?.google_review_url || "").trim();
      const mapsLine = /^https:\/\//i.test(mapsUrl) && campusLoc?.id ? `\nGoogle Directions: ${siteOrigin}/m/${campusLoc.id}` : "";

      const { data: careAccess } = await db.rpc("create_patient_portal_session", {
        p_organization_id: message.organization_id,
        p_phone: context.patient_phone || contactPhone,
        p_conversation_id: message.conversation_id,
        p_scope: "all",
      });
      const careUrl = formatCareCardUrl(siteOrigin, careAccess);
      const carePassLine = careUrl ? `\nYour Booking Card: ${careUrl}` : "";

      await sendButtons(
        `✅ *Booking Confirmed* — ${context.patient_name}\n${timeStr}\n${doc}${dept}${branchTitle}${addrLine}${mapsLine}\n\nBooking Ref: ${ref}${feeStr}${carePassLine}\n\nPlease arrive 10 minutes early.`,
        [
          { id: "1", title: "Reschedule" },
          { id: "2", title: "Cancel booking" },
          { id: "3", title: "Main menu" },
        ],
        "Reply 1, 2, or MENU anytime"
      );

      if (finalApptId) {
        runInBackground(
          postInternalNextApi(
            siteOrigin,
            "/api/appointments/notify-booking",
            message.organization_id,
            String(finalApptId),
            { action: "confirmed" }
          )
        );
      }

      context.managed_appointment = {
        id: finalApptId,
        starts_at: context.slot.starts_at,
        service_id: context.service.id,
        location_id: context.location?.id,
        resource_id: context.resource.id,
        service: context.service,
        location: context.location,
        resource: context.resource,
      };
      await update("manage_booking_action", context);
      return json({ ok: true, booking_confirmed: true, reference: ref, payment_mode: selectedPaymentMode });
    }
    await update("welcome",identityContext());return json({ok:true,payment_mode:selectedPaymentMode});
  };

  const sendPortalLink = async (scope: "bookings" | "records") => {
    if (!settings.allow_secure_history) {
      await send("Secure patient access is not enabled for this clinic. Reply 9 for human assistance.");
      return;
    }
    const { data: access, error } = await db.rpc("create_patient_portal_session", {
      p_organization_id: message.organization_id,
      p_phone: message.contact_address,
      p_conversation_id: message.conversation_id,
      p_scope: scope,
    });
    if (error) throw error;
    if (!access?.found) {
      await send("We could not match this WhatsApp number to a patient profile. Reply 9 and the clinic team will verify your details.");
      return;
    }
    const baseUrl = String(settings.patient_portal_base_url ?? "").replace(/\/$/, "");
    const label = scope === "bookings" ? "appointments" : "approved visit records";
    await send(`Open your secure ${label}: ${baseUrl}/patient?token=${access.token}\n\nThis private link expires in 15 minutes. Do not forward it.`);
  };

  const sendDirectoryBrochure = async () => {
    const {data:page}=await db.from("booking_pages").select("slug").eq("organization_id",message.organization_id).eq("active",true).maybeSingle();
    const baseUrl=String(settings.patient_portal_base_url??"").replace(/\/$/,"");
    if(!page?.slug||!baseUrl){await send("The doctor directory is being updated. Reply 7 for the front desk or 9 for clinic assistance.");return;}
    await send(`Doctor directory & clinic brochure (PDF):\n${baseUrl}/book/${page.slug}/brochure\n\nIt contains publicly listed doctors, clinic locations and contact details. Reply MENU anytime to return.`);
  };

  const sendClinicInfo = async () => {
    const [{data:profile},{data:allLocations},{data:rules}]=await Promise.all([
      db.from("onboarding_profiles").select("business_name,primary_phone").eq("organization_id",message.organization_id).maybeSingle(),
      db.from("business_locations").select("id,name,location_type,address,phone,google_maps_url").eq("organization_id",message.organization_id).eq("active",true).order("created_at").limit(35),
      db.from("availability_rules").select("location_id,weekday,start_time,end_time,resource:booking_resources(name)").eq("organization_id",message.organization_id).eq("active",true).order("weekday").limit(10),
    ]);
    const branchLocations = (allLocations ?? []).filter((l: any) => l.location_type !== "chamber");
    const locations = (branchLocations.length > 0 ? branchLocations : (allLocations ?? [])).slice(0, 10);
    const days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
    const formatTime=(value:string)=>{const [hour,minute]=String(value).slice(0,5).split(":").map(Number);const suffix=hour>=12?"pm":"am";const twelve=hour%12||12;return `${twelve}:${String(minute).padStart(2,"0")} ${suffix}`};
    const locationLines=(locations??[]).map((location:any,index:number)=>{
      const locationRules=(rules??[]).filter((rule:any)=>rule.location_id===location.id);
      const timings=locationRules.map((rule:any)=>`${rule.resource?.name??"Clinic"}: ${days[Number(rule.weekday)]??""} ${formatTime(rule.start_time)}–${formatTime(rule.end_time)}`);
      return [`${index+1}. ${location.name}`,timings.length?timings.join("\n"):"Timings are being updated.",addressText(location.address)||"Address is being updated.",location.google_maps_url?`Google Maps: ${location.google_maps_url}`:"",location.phone?`Front desk: ${location.phone}`:""].filter(Boolean).join("\n");
    });
    await send(`${profile?.business_name??"Clinic"} timings & location\n\n${locationLines.length?locationLines.join("\n\n"):"Location details have not yet been recorded."}\n\nLive appointment availability is confirmed when you choose an appointment.`);
  };

  const sendFrontDesk = async () => {
    const [{data:profile},{data:location}]=await Promise.all([
      db.from("onboarding_profiles").select("business_name,primary_phone").eq("organization_id",message.organization_id).maybeSingle(),
      db.from("business_locations").select("phone").eq("organization_id",message.organization_id).eq("active",true).not("phone","is",null).order("created_at").limit(1).maybeSingle(),
    ]);
    const phone=profile?.primary_phone??location?.phone;
    await send(phone?`${profile?.business_name??"Clinic"} front desk: ${phone}\n\nPlease call during clinic hours. Reply MENU to return to patient services.`:"The clinic front-desk number has not been recorded yet. Reply 9 and the clinic team will assist you here.");
  };

  // Universal Express Helpers (Today / Tomorrow / Week + Solo Shortcut + Option B Name & Age)
  const runExpressSnapshot = async (
    branchId?: string | null,
    deptId?: string | null,
    targetDate?: string | null,
    includeSlots = true
  ) => {
    const { data, error } = await db.rpc("express_booking_snapshot", {
      p_organization_id: message.organization_id,
      p_branch_id: branchId || null,
      p_department_id: deptId || null,
      p_patient_phone: message.contact_address,
      p_target_date: targetDate || null,
      p_include_slots: includeSlots,
    });
    if (error) console.error("[Concierge] express_booking_snapshot error:", error);
    return (data || null) as any;
  };

  const mapDocPaymentModes = (doc: any): string[] => {
    if (doc?.payment_mode === "PAY_ONLINE") return ["full_online"];
    if (doc?.payment_mode === "HYBRID") return ["pay_at_location", "full_online"];
    return ["pay_at_location"];
  };

  const sendOptionBNameAgePrompt = async (forceAskInput = false) => {
    const timeZone = chamberTimeZone(context);
    const timeFormatted = fullAppointment(context.slot.starts_at, timeZone);
    const doctorLabel = String(context.resource?.name ?? "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
    const qualLabel = context.express_doc_qual ? ` (${context.express_doc_qual})` : "";
    const deptLabel = context.department?.name ? ` • ${context.department.name}` : "";
    const branchLabel = context.campus_location?.name ? `\n🏥 Branch: ${context.campus_location.name}` : "";
    const feePaise = Number(context.fee_paise ?? 0);
    const modes: string[] = Array.isArray(context.quick_payment_modes) ? context.quick_payment_modes : ["pay_at_location"];
    const paySummaryLabel = modes.every((m: string) => m !== "pay_at_location")
      ? "Online Payment Link"
      : modes.length > 1
        ? "Pay at Clinic or Online"
        : "Pay at Clinic";
    const rsAmt = feePaise > 0 ? Math.max(0, Math.round(feePaise / 100)) : 0;
    const feeLine = rsAmt > 0 ? `\n💰 Fee: ${rsAmt}/- · ${paySummaryLabel}` : `\n💳 Payment: ${paySummaryLabel}`;

    const summaryBlock = `⏳ *Earliest Slot Locked*\n📅 ${timeFormatted}\n👨‍⚕️ ${doctorLabel}${qualLabel}${deptLabel}${branchLabel}${feeLine}`;

    const savedName = String(context.patient_profile?.full_name || "").trim();
    const savedAge = context.patient_profile?.age;
    if (!forceAskInput && savedName.length >= 2 && typeof savedAge === "number" && savedAge >= 0) {
      const firstWord = savedName.split(/\s+/)[0] || savedName;
      const btnTitle = `${firstWord}, ${savedAge}y`.length <= 20 ? `${firstWord}, ${savedAge}y` : "Confirm Saved Name";
      await sendButtons(
        `${summaryBlock}\n\nConfirm for *${savedName} (${savedAge} yrs)*, or reply with *Patient Full Name, Age* (e.g. \`Anita Sen, 34\`) if booking for someone else:`,
        [
          { id: "confirm_saved_profile", title: btnTitle },
          { id: "edit_name_age", title: "Other Patient" },
        ],
        "We use your number for booking & updates only"
      );
      await update("quick_name", context);
      return json({ ok: true, option_b_saved_profile_prompt: true });
    }

    const waName = !forceAskInput && isCleanWaName(context.patient_profile?.whatsapp_name)
      ? String(context.patient_profile.whatsapp_name).trim()
      : "";
    const bodyText = `${summaryBlock}\n\nPlease reply with *Patient Full Name & Age* together to confirm:\n👉 Example: \`Rahul Sen, 34\``;
    if (waName) {
      const firstWa = waName.split(/\s+/)[0] || waName;
      await sendButtons(
        bodyText,
        [{ id: "use_wa_profile_name", title: `Book as ${firstWa}`.slice(0, 20) }],
        "Or type any patient Name & Age (e.g. Anita Sen, 34)"
      );
    } else {
      await send(`${bodyText}\n\n_(Reply MENU anytime to restart)_`);
    }
    await update("quick_name", context);
    return json({ ok: true, option_b_name_age_prompt: true });
  };

  const lockExpressDoctorAndPromptNameAge = async (doc: any, targetDate: string) => {
    context.resource = { id: doc.resource_id, name: doc.doctor_name, timezone: doc.timezone || "Asia/Kolkata" };
    context.express_doc_qual = doc.qualifications || doc.specialization || "";
    context.location = { id: doc.location_id, name: doc.location_name || context.campus_location?.name || "Clinic", timezone: doc.timezone || "Asia/Kolkata" };
    context.service = { id: doc.service_id, name: doc.service_name || "Doctor Consultation", price_paise: doc.fee_paise || 0 };
    context.slot = { starts_at: doc.next_slot_starts_at, date: targetDate };
    context.date = targetDate;
    context.target_date = targetDate;
    context.fee_paise = doc.effective_fee_paise ?? doc.fee_paise ?? 0;
    context.quick_payment_modes = mapDocPaymentModes(doc);
    context.is_quick_booking = true;
    delete context.express_doctors;
    delete context.express_doc_page;
    return await sendOptionBNameAgePrompt(false);
  };

  const completeQuickBooking = async () => {
    context.booking_contact_name = context.patient_name;
    context.patient_relationship = "self";
    context.booking_contact_phone = digits(message.contact_address);
    context.patient_phone = context.booking_contact_phone;

    const { data: consentId } = await db.rpc("record_whatsapp_booking_consent", {
      p_organization_id: message.organization_id,
      p_conversation_id: message.conversation_id,
      p_session_id: session.id,
      p_source_message_id: message.id,
      p_channel_identity: message.contact_address,
      p_notice_version: "whatsapp-booking-v1",
      p_notice_text: consentNotice,
      p_action: "accepted",
    });
    context.consent_evidence_id = consentId;
    context.consent_source_message_id = message.id;

    const modes = Array.isArray(context.quick_payment_modes) && context.quick_payment_modes.length
      ? context.quick_payment_modes
      : ["pay_at_location"];

    if (modes.length === 1) {
      return await finishBooking(modes[0]);
    }

    context.payment_modes = modes;
    const fullFee = Number(context.fee_paise ?? context.service?.price_paise ?? 0);
    await sendButtons(
      `Choose payment method for *${context.patient_name}*${typeof context.patient_age === "number" ? ` (${context.patient_age} yrs)` : ""}:\n${modes.map((m: string, idx: number) => `${idx + 1}. ${paymentModeLabel(m)}${fullFee > 0 ? ` — ${inr(fullFee)}` : ""}`).join("\n")}`,
      modes.map((m: string, idx: number) => ({ id: String(idx + 1), title: paymentModeLabel(m) })),
      "Online payments open a secure checkout link"
    );
    await update("payment", context);
    return json({ ok: true, express_payment_choice: true });
  };

  const sendExpressDatePicker = async (customHeading?: string) => {
    const opts: any[] = Array.isArray(context.date_options) ? context.date_options : [];
    const todayOpt = opts[0];
    const tomorrowOpt = opts[1];
    const todayText = todayOpt?.short_label === "Today" ? todayOpt.label.replace(/^Today\s*/i, "").replace(/^\((.*)\)$/, "$1") : "Earliest today";
    const tomorrowText = tomorrowOpt?.short_label === "Tomorrow" ? tomorrowOpt.label.replace(/^Tomorrow\s*/i, "").replace(/^\((.*)\)$/, "$1") : "Earliest tomorrow";
    const branchNote = context.campus_location?.name ? ` at *${context.campus_location.name}*` : "";
    const heading = customHeading || `When would you like to visit${branchNote}?\n\n• *Today* (${todayText})\n• *Tomorrow* (${tomorrowText})\n• *Other Date* (Browse next 7 days)\n\n_Earliest available slot will be booked automatically:_`;
    await sendButtons(
      heading,
      [
        { id: "express_today", title: "Today" },
        { id: "express_tomorrow", title: "Tomorrow" },
        { id: "express_other_date", title: "📅 Other Date" },
      ],
      "Reply MENU anytime"
    );
    await update("express_date", context);
    return json({ ok: true, express_date_picker: true });
  };

  const sendExpressWeekPicker = async (isSolo = false) => {
    const opts: any[] = Array.isArray(context.date_options) ? context.date_options.slice(2, 9) : [];
    const fallbackDates = nextSevenDates().slice(1).map((d: string) => ({ date: d, label: fullDate(d).slice(0, 24) }));
    const weekRows = (opts.length ? opts : fallbackDates).slice(0, 8).map((d: any) => ({
      id: `express_week_${d.date}`,
      title: String(d.label || d.date).slice(0, 24),
      description: "Earliest available slot on this date",
    }));
    await sendList(
      "Choose a date from the upcoming week:\n_After selecting your date, we'll show available doctors immediately._",
      "Choose date",
      weekRows,
      "Upcoming week",
      "Tap a day to continue"
    );
    await update(isSolo ? "solo_date" : "express_date", context);
    return json({ ok: true, express_week_picker: true });
  };

  const openMainMenu = async (prefixNotice = "") => {
    delete context.welcome_choice_shown;
    context.viewing_main_menu = true;
    const [{ data: clinicProfile }] = await Promise.all([
      db.from("onboarding_profiles").select("business_name,clinic_mode,primary_phone").eq("organization_id", message.organization_id).maybeSingle(),
    ]);
    const clinicName = clinicProfile?.business_name || context.clinic_name || "the clinic";
    const recoveryNotice = recoveredExpiredSession ? "Your previous booking session expired, so I started a fresh secure session.\n\n" : "";
    const startNotice = lower === "start" ? "Clinic booking and care messages are active again. Marketing remains off unless you separately opt in.\n\n" : "";
    const customWelcome = settings.welcome_message && settings.welcome_message !== "Welcome. I can help you book an appointment, view an existing booking, or speak with our team."
      ? settings.welcome_message
      : `Welcome to ${clinicName}. I can help you book an appointment, view an existing booking, or speak with our team.`;
    const menuBody = `${prefixNotice}${recoveryNotice}${startNotice}${bookingMenu(customWelcome, context.patient_profile?.full_name, clinicName)}\n\n_By booking, you consent to appointment updates & Care Pass reminders via WhatsApp & voice._`;
    const menuRows = [
      { id: "1", title: "Choose appointment", description: "Recommended" },
      { id: "2", title: "My bookings" },
      { id: "3", title: "Last visit / prescription" },
      ...(context.returning_patient ? [{ id: "4", title: "Repeat appointment" }] : []),
      { id: "5", title: "Doctor directory & PDF", description: "Doctors and clinic brochure" },
      { id: "6", title: "Timings & location", description: "Clinic details" },
      { id: "7", title: "Speak to front desk", description: "Clinic phone number" },
      { id: "9", title: "Human assistance" },
    ];
    await sendList(menuBody, "Open menu", menuRows, "Patient services", "Type MENU anytime to restart");
    await update("welcome", context);
    return json({ ok: true, main_menu: true });
  };

  const sendExpressDoctorList = async (doctors: any[], deptName: string, requestedPage = 0, showChangeDept = true) => {
    const pageSize = 7;
    const pageCount = Math.max(1, Math.ceil(doctors.length / pageSize));
    const page = Math.min(Math.max(0, requestedPage), pageCount - 1);
    const start = page * pageSize;
    const visible = doctors.slice(start, start + pageSize);

    context.express_doctors = doctors;
    context.express_doc_page = page;
    context.express_doc_show_dept_back = showChangeDept;

    const explicitDate = context.target_date;
    const dateOpt = explicitDate ? (context.date_options || []).find((d: any) => d.date === explicitDate) : null;
    const dateHeading = explicitDate ? (dateOpt?.label || explicitDate) : "Earliest Available";

    const rows = visible.map((doc: any, idx: number) => {
      const qual = String(doc.qualifications || doc.specialization || "Consultant").trim();
      const feeStr = Number(doc.effective_fee_paise || 0) > 0 ? inr(doc.effective_fee_paise) : "Consult";
      const isFeatured = Number(doc.display_priority ?? 100) <= 20;
      const featuredTag = isFeatured ? "⭐ Recommended · " : "";
      // When browsing across Today+Tomorrow (explicitDate is null), keep full day label so Today vs Tomorrow is crystal clear
      const slotText = explicitDate
        ? String(doc.next_slot_label || "").replace(/^(Today|Tomorrow|[A-Za-z]{3}\s+\d{1,2}\s+[A-Za-z]{3})\s+/i, "")
        : String(doc.next_slot_label || "");
      const desc = `${featuredTag}${qual} · ${feeStr} · Next: ${slotText}`.slice(0, 72);
      return {
        id: `exp_doc_${start + idx}`,
        title: String(doc.doctor_name || "Doctor").replace(/^dr\.?\s*/i, "Dr. ").slice(0, 24),
        description: desc,
      };
    });

    if (page > 0 && rows.length < 10) rows.push({ id: "exp_doc_prev", title: "« Previous doctors", description: "View previous doctors" });
    if (page < pageCount - 1 && rows.length < 10) rows.push({ id: "exp_doc_next", title: "More doctors »", description: `View remaining (${doctors.length - (start + visible.length)})` });
    if (rows.length < 10) rows.push({ id: "exp_change_date", title: "📅 Change Date", description: "Switch Today / Tomorrow / Week" });
    if (showChangeDept && rows.length < 10) {
      rows.push({ id: "exp_change_dept", title: "« All Departments", description: "Pick another speciality" });
    } else if (!showChangeDept && rows.length < 10) {
      rows.push({ id: "main_menu", title: "📋 Menu / Reception", description: "Bookings, timings & help" });
    }

    const lines = visible.map((doc: any, i: number) => {
      const qual = doc.qualifications || doc.specialization || "";
      const feeStr = Number(doc.effective_fee_paise || 0) > 0 ? ` · ${inr(doc.effective_fee_paise)}` : "";
      const star = Number(doc.display_priority ?? 100) <= 20 ? " ⭐" : "";
      return `${start + i + 1}. *${String(doc.doctor_name).replace(/^dr\.?\s*/i, "Dr. ")}*${star}${qual ? ` (${qual})` : ""}${feeStr} — Next: ${doc.next_slot_label}`;
    }).join("\n");

    const branchPrefix = context.campus_location?.name ? `${context.campus_location.name} · ` : "";
    await sendList(
      `🩺 *${deptName}* (${branchPrefix}${dateHeading})\n\n${lines}\n\nTap a doctor to lock their earliest slot immediately:`,
      "Choose doctor",
      rows.slice(0, 10),
      deptName.slice(0, 24),
      "Instant confirmation after patient Name & Age"
    );
    await update("express_doctor", context);
    return json({ ok: true, express_doctor_list: true, count: doctors.length });
  };

  const advanceAfterDateSelection = async (targetDate: string | null, openingOnGreeting = false) => {
    context.target_date = targetDate;
    const snap = await runExpressSnapshot(context.campus_location?.id || null, null, targetDate, false);
    if (!snap?.ok) {
      await send("Could not load clinic availability right now. Reply MENU to retry.");
      await update("welcome", identityContext());
      return json({ ok: false, error: "snapshot_failed" });
    }
    if (snap.clinic_name) context.clinic_name = snap.clinic_name;
    if (snap.date_options) context.date_options = snap.date_options;
    if (snap.patient) context.patient_profile = { ...(context.patient_profile || {}), ...snap.patient };

    const openDocs: any[] = Array.isArray(snap.doctors) ? snap.doctors : [];
    const dateOpt = targetDate ? (snap.date_options || []).find((d: any) => d.date === targetDate) : null;
    const dateText = targetDate ? (dateOpt?.label || targetDate) : "Earliest Open";

    if (openDocs.length === 0) {
      return await sendExpressDatePicker(`No doctors have open slots ${targetDate ? `on *${dateText}*` : "right now"}.\nPlease pick another date:`);
    }

    // Solo Clinic direct shortcut (1 Branch, 1 Dept, 1 Doctor -> Today / Tomorrow / Other Date buttons)
    if (snap.is_solo_clinic) {
      const soloSent = await sendSoloClinicWelcome(snap);
      if (soloSent) return json({ ok: true, solo_clinic_welcome: true });
    }

    // Symptom-preselected department shortcut -> fetch live slots ONLY for that department
    if (context.preselected_department?.id) {
      const deptSnap = await runExpressSnapshot(context.campus_location?.id || null, context.preselected_department.id, targetDate, true);
      const deptDocs = Array.isArray(deptSnap?.doctors) ? deptSnap.doctors : [];
      if (deptDocs.length > 0) {
        context.department = context.preselected_department;
        delete context.preselected_department;
        return await sendExpressDoctorList(deptDocs, context.department.name, 0, true);
      }
    }

    const allDepts: any[] = Array.isArray(snap.departments) ? snap.departments : [];
    const deptsWithOpenDocs = allDepts.filter((dept: any) =>
      openDocs.some((doc: any) => Array.isArray(doc.department_ids) && doc.department_ids.includes(dept.id))
    );
    const displayDepts = deptsWithOpenDocs.length > 0 ? deptsWithOpenDocs : allDepts;

    if (displayDepts.length > 1) {
      context.departments = displayDepts.map((dept: any) => {
        const count = openDocs.filter((doc: any) => Array.isArray(doc.department_ids) && doc.department_ids.includes(dept.id)).length;
        return {
          ...dept,
          description: count > 0
            ? `${count} doctor${count > 1 ? "s" : ""} open${targetDate ? ` on ${dateOpt?.short_label || targetDate}` : ""}`
            : (dept.description || "Clinic department"),
        };
      });
      context.dept_page = await sendDepartmentPage(context.departments, 0, {
        showChangeDate: true,
        showMainMenu: openingOnGreeting,
        branchName: context.campus_location?.name || context.clinic_name,
        dateLabel: dateText,
      });
      await update("department", context);
      return json({ ok: true, express_departments: true, target_date: targetDate });
    }

    // Single-Speciality Multi-Doctor Clinic -> compute live slots and open Doctors directly!
    const slotSnap = await runExpressSnapshot(
      context.campus_location?.id || null,
      displayDepts[0]?.id || null,
      targetDate,
      true
    );
    const slottedDocs = Array.isArray(slotSnap?.doctors) && slotSnap.doctors.length > 0 ? slotSnap.doctors : openDocs;
    const singleDeptName = displayDepts[0]?.name || context.clinic_name || "Available Doctors";
    if (displayDepts[0]) context.department = displayDepts[0];
    return await sendExpressDoctorList(slottedDocs, singleDeptName, 0, false);
  };

  const launchFlashEntry = async (snap: any, clinicName: string, qrBranch: any = null, symMatch: any = null) => {
    context.is_quick_booking = true;
    context.clinic_name = clinicName;
    if (snap?.date_options) context.date_options = snap.date_options;
    if (snap?.patient) context.patient_profile = { ...(context.patient_profile || {}), ...snap.patient };
    if (!context.service?.id) {
      const { data: firstSvc } = await db
        .from("organization_services")
        .select("id,name,duration_minutes,price_paise")
        .eq("organization_id", message.organization_id)
        .eq("active", true)
        .eq("booking_enabled", true)
        .order("name")
        .limit(1)
        .maybeSingle();
      context.service = firstSvc ?? { id: "default", name: "Consultation", duration_minutes: 30, price_paise: 0 };
    }

    if (qrBranch) {
      context.campus_location = qrBranch;
    }

    if (symMatch) {
      context.flow_department_id = symMatch.department.id;
      context.preselected_department = symMatch.department;
      if (symMatch.emergency) {
        await send("⚠️ *If this is a medical emergency, please visit the nearest hospital emergency desk or call 112 immediately.*\n\nShowing urgent consultation availability:");
      }
      if (snap?.branches?.length > 1 && !qrBranch) {
        // Multi-branch symptom triage: let them tap branch in 1 click, then open that dept's doctors directly
        const branches: any[] = snap.branches;
        context.flash_branches = branches;
        if (branches.length === 2) {
          const b0Title = compactBranchButtonTitle(branches[0].name, clinicName, 1);
          const b1Title = compactBranchButtonTitle(branches[1].name, clinicName, 2);
          await sendButtons(
            `Based on your message, *${symMatch.department.name}* at *${clinicName}* is the best fit.\nSelect your preferred branch:`,
            [
              { id: "flash_branch_0", title: b0Title },
              { id: "flash_branch_1", title: b1Title },
              { id: "9", title: "Talk to Reception" },
            ],
            "Reply MENU anytime"
          );
          await update("location", context);
          return json({ ok: true, symptom_flash_branch: symMatch.department.name });
        }
      }
      return await advanceAfterDateSelection(null, true);
    }

    if (snap?.is_solo_clinic) {
      const soloSent = await sendSoloClinicWelcome(snap);
      if (soloSent) return json({ ok: true, solo_clinic_welcome: true });
    }

    const branches: any[] = Array.isArray(snap?.branches) ? snap.branches : [];
    const distinctAddresses = new Set(branches.map((loc: any) => {
      const addr = loc.address;
      return typeof addr === "object" && addr ? `${addr.line1 || ""}|${addr.city || ""}`.toLowerCase().trim() : String(addr || "").toLowerCase().trim();
    }));
    const isSingleCampus = branches.length <= 1 || (branches.length === 2 && distinctAddresses.size === 1 && !distinctAddresses.values().next().value);

    if (!isSingleCampus && !context.campus_location && branches.length >= 2) {
      context.flash_branches = branches;
      if (branches.length === 2) {
        const b0Label = compactBranchButtonTitle(branches[0].name, clinicName, 1);
        const b1Label = compactBranchButtonTitle(branches[1].name, clinicName, 2);
        const b0Addr = addressText(branches[0].address);
        const b1Addr = addressText(branches[1].address);
        const addrLines = [
          b0Addr ? `• *${b0Label}:* ${b0Addr}` : null,
          b1Addr ? `• *${b1Label}:* ${b1Addr}` : null,
        ].filter(Boolean).join("\n");
        await sendButtons(
          `Welcome to *${clinicName}*!\nSelect a branch for instant appointment booking (earliest slot):${addrLines ? `\n\n${addrLines}` : ""}`,
          [
            { id: "flash_branch_0", title: b0Label },
            { id: "flash_branch_1", title: b1Label },
            { id: "main_menu", title: "Menu / Reception" },
          ],
          "Tap branch to book or Menu for bookings & timings"
        );
        await update("location", context);
        return json({ ok: true, flash_2branch_buttons: true });
      }

      const branchRows = [
        ...branches.slice(0, 9).map((x: any, i: number) => ({
          id: `flash_branch_${i}`,
          title: x.name.slice(0, 24),
          description: addressText(x.address).slice(0, 72) || "Clinic branch",
        })),
        { id: "main_menu", title: "📋 Menu / Reception", description: "Bookings, timings & help" },
      ];
      await sendList(
        `Welcome to *${clinicName}*!\nChoose your branch to book the earliest available slot:\n${branches.slice(0, 9).map((x: any, i: number) => `${i + 1}. ${x.name}`).join("\n")}`,
        "Choose branch",
        branchRows,
        "Clinic branches",
        "Instant booking in 3 taps"
      );
      await update("location", context);
      return json({ ok: true, flash_branch_list: true });
    }

    if (!context.campus_location && branches.length === 1) {
      context.campus_location = branches[0];
    }
    return await advanceAfterDateSelection(null, true);
  };

  const sendSoloClinicWelcome = async (snap: any) => {
    const clinicName = snap.clinic_name || "the clinic";
    const opts: any[] = Array.isArray(snap.date_options) ? snap.date_options : [];
    const todayDate = opts[0]?.date;
    const tomorrowDate = opts[1]?.date;

    const [todaySnap, tomorrowSnap] = await Promise.all([
      todayDate ? runExpressSnapshot(snap.branches?.[0]?.id || null, null, todayDate) : Promise.resolve(null),
      tomorrowDate ? runExpressSnapshot(snap.branches?.[0]?.id || null, null, tomorrowDate) : Promise.resolve(null),
    ]);

    const todayDoc = todaySnap?.doctors?.[0] || null;
    const tomorrowDoc = tomorrowSnap?.doctors?.[0] || null;
    const baseDoc = todayDoc || tomorrowDoc || snap.doctors?.[0] || null;

    if (!baseDoc) {
      return false;
    }

    const docLabel = String(baseDoc.doctor_name).replace(/^dr\.?\s*/i, "Dr. ");
    const qual = baseDoc.qualifications || baseDoc.specialization || "";
    const feeStr = Number(baseDoc.effective_fee_paise || 0) > 0 ? inr(baseDoc.effective_fee_paise) : "Confirmed at Clinic";
    const todayTime = todayDoc ? String(todayDoc.next_slot_label).replace(/^Today\s+/i, "") : "No slots left";
    const tomorrowTime = tomorrowDoc ? String(tomorrowDoc.next_slot_label).replace(/^Tomorrow\s+/i, "") : "Not open";

    context.is_quick_booking = true;
    context.is_solo_clinic = true;
    context.date_options = opts;
    context.campus_location = snap.branches?.[0] || null;
    if (snap.patient) context.patient_profile = { ...(context.patient_profile || {}), ...snap.patient };

    const buttons: Array<{ id: string; title: string }> = [];
    if (todayDoc) buttons.push({ id: "solo_date_today", title: `Today · ${todayTime}`.slice(0, 20) });
    if (tomorrowDoc) buttons.push({ id: "solo_date_tomorrow", title: `Tomorrow · ${tomorrowTime}`.slice(0, 20) });
    buttons.push({ id: "solo_date_other", title: "📅 Other Date" });
    if (buttons.length < 3) buttons.push({ id: "main_menu", title: "📋 Main Menu" });

    const body = `Welcome to *${clinicName}*.\n\n👨‍⚕️ *${docLabel}*${qual ? ` (${qual})` : ""}\n💰 Consultation Fee: ${feeStr}\n\n• *Today:* ${todayTime}\n• *Tomorrow:* ${tomorrowTime}\n\nTap a day to book the earliest available slot:`;
    await sendButtons(body, buttons.slice(0, 3), "Reply MENU anytime for Main Menu or Reception");
    await update("solo_date", context);
    return true;
  };

  if (state === "welcome") {
    const isMainMenuTrigger = lower === "menu" || lower === "main menu" || inbound === "main_menu" || (!reset && context.welcome_choice_shown && (inbound === "2" || lower === "more"));
    const wantsBooking = !reset && (inbound === "1" || lower === "book" || lower === "quick" || lower === "express" || inbound === "quick_booking" || inbound === "express_booking");

    if (isMainMenuTrigger) {
      return await openMainMenu();
    }

    if (wantsBooking) {
      const isExpress = true;
      context.is_quick_booking = true;

      const [{ data: services }, { data: locations }, { data: profile }] = await Promise.all([
        db.from("organization_services").select("id,name,duration_minutes,price_paise").eq("organization_id", message.organization_id).eq("active", true).eq("booking_enabled", true).order("name"),
        db.from("business_locations").select("id,name,location_type,address,timezone").eq("organization_id", message.organization_id).eq("active", true).order("created_at"),
        db.from("onboarding_profiles").select("business_name,clinic_mode,primary_phone").eq("organization_id", message.organization_id).maybeSingle(),
      ]);

      const activeServices = services ?? [];
      const activeLocations = locations ?? [];
      const activeBranches = activeLocations.filter((loc: any) => loc.location_type !== "chamber");
      const branchChoices = activeBranches.length > 0 ? activeBranches : [];

      const distinctAddresses = new Set(branchChoices.map((loc: any) => {
        const addr = loc.address;
        return typeof addr === "object" && addr ? `${addr.line1 || ""}|${addr.city || ""}`.toLowerCase().trim() : String(addr || "").toLowerCase().trim();
      }));
      const isSingleCampus = branchChoices.length <= 1 || (branchChoices.length === 2 && distinctAddresses.size === 1 && !distinctAddresses.values().next().value);

      if (isExpress) {
        context.service = activeServices[0] ?? { id: "default", name: "Consultation", duration_minutes: 30, price_paise: 0 };
        const snap = await runExpressSnapshot(context.campus_location?.id || null, context.preselected_department?.id || null, null, false);
        if (snap?.ok) {
          return await launchFlashEntry(snap, snap.clinic_name || profile?.business_name || "the clinic", context.campus_location || null, context.preselected_department ? { department: context.preselected_department, emergency: false } : null);
        }
      }

      if (!isExpress && activeServices.length > 1) {
        context.services = activeServices;
        context.is_single_campus = isSingleCampus;
        const body = `Choose a service:\n${activeServices.map((x: any, i: number) => `${i + 1}. ${x.name} · ${x.duration_minutes} min`).join("\n")}`;
        await sendList(body, "Choose service", activeServices.map((x: any, i: number) => ({ id: String(i + 1), title: x.name, description: `${x.duration_minutes} min` })), "Services");
        await update("service", context);
        return json({ ok: true });
      }

      context.service = activeServices[0] ?? { id: "default", name: "Consultation", duration_minutes: 30, price_paise: 0 };

      if (!isExpress && !isSingleCampus) {
        context.locations = branchChoices;
        const body = `Choose a clinic branch:\n${branchChoices.map((x: any, i: number) => `${i + 1}. ${x.name}${addressText(x.address) ? ` — ${addressText(x.address)}` : ""}`).join("\n")}`;
        await sendList(body, "Choose branch", branchChoices.map((x: any, i: number) => ({ id: String(i + 1), title: x.name.slice(0, 24), description: addressText(x.address).slice(0, 72) })), "Branches");
        await update("location", context);
        return json({ ok: true });
      }

      if (profile?.clinic_mode === "multi_doctor_clinic") {
        const { data: depts } = await db.from("clinic_departments").select("id,name,description,sort_order").eq("organization_id", message.organization_id).order("sort_order", { ascending: true }).order("name", { ascending: true });
        if (depts && depts.length > 0) {
          context.departments = depts;
          if (isExpress && context.preselected_department) {
            const matchedPreDept = depts.find((d: any) => d.id === context.preselected_department.id) || context.preselected_department;
            context.department = matchedPreDept;
            delete context.preselected_department;
            const { data: deptLinks } = await db.from("provider_departments").select("department_id,resource_id,resource:booking_resources(id,name,timezone)").eq("organization_id", message.organization_id).eq("department_id", matchedPreDept.id);
            const deptRes = (deptLinks ?? []).map((l: any) => l.resource).filter(Boolean);
            if (deptRes.length > 0) {
              const { data: deptAssigns } = await db.from("provider_location_assignments").select("resource_id,location_id,location:business_locations(id,name,address,timezone)").eq("organization_id", message.organization_id).in("resource_id", deptRes.map((r: any) => r.id)).eq("active", true);
              context.resources = deptRes;
              context.assignments = deptAssigns ?? [];
              context.resource_mode = "any";
              const sentPre = await sendQuickSlots(deptRes, `Earliest available slots in ${matchedPreDept.name}`);
              if (sentPre) return json({ ok: true, symptom_preselected_quick: true });
            }
          }
          if (isExpress) {
            context.is_quick_booking = true;
            context.dept_page = await sendDepartmentPage(depts, 0);
            await update("department", context);
            return json({ ok: true, multi_doctor: true, quick: true });
          }
          await sendButtons(
            `Welcome to ${profile?.business_name || "the clinic"}.\nHow would you like to book?\n\n1. ⚡ Quick Booking (Recommended — Earliest open slots)\n2. 🗓️ Standard Booking (Browse doctors & dates)`,
            [
              { id: "quick_booking", title: "⚡ Quick Booking" },
              { id: "standard_booking", title: "🗓️ Standard Booking" },
            ]
          );
          await update("booking_mode", context);
          return json({ ok: true, multi_doctor: true });
        }
      }

      const { data: assignments } = await db.from("provider_location_assignments").select("resource_id,location_id,location:business_locations(id,name,address,timezone),resource:booking_resources(id,name,timezone)").eq("organization_id", message.organization_id).eq("active", true);
      const uniqueResources = new Map<string, any>();
      for (const a of assignments ?? []) if (a.resource && !uniqueResources.has(a.resource_id)) uniqueResources.set(a.resource_id, a.resource);
      context.resources = [...uniqueResources.values()];
      context.assignments = assignments ?? [];

      if (context.resources.length === 1 || isExpress) {
        context.resource = context.resources[0] ?? { id: "default", name: "Doctor" };
        const assign = context.assignments.find((a: any) => a.resource_id === context.resource.id);
        if (assign?.location) context.location = assign.location;
        delete context.resources;
        delete context.assignments;

        const sent = await sendQuickSlots([context.resource], `Earliest available slots for ${context.resource.name}`);
        if (sent) return json({ ok: true, solo_quick_booking: true });

        const { data: rules } = await db.from("availability_rules").select("weekday").eq("organization_id", message.organization_id).eq("resource_id", context.resource.id).eq("active", true);
        const activeWeekdays = new Set((rules ?? []).map((r: any) => Number(r.weekday)));
        const timeZone = chamberTimeZone(context);
        context.dates = nextWorkingDates(activeWeekdays, 7, timeZone);
        const rows = context.dates.map((x: string, i: number) => ({ id: String(i + 1), title: fullDate(x, timeZone).slice(0, 24) }));
        await sendList(`Choose a date for ${context.resource.name}:\n${rows.map((x: any) => `${x.id}. ${x.title}`).join("\n")}`, "Choose date", rows, "Available dates");
        await update("date", context);
        return json({ ok: true });
      }

      const rows = context.resources.map((x: any, i: number) => ({ id: String(i + 1), title: x.name.slice(0, 24) }));
      await sendList(`Choose a doctor/provider:\n${context.resources.map((x: any, i: number) => `${i + 1}. ${x.name}`).join("\n")}`, "Choose doctor", rows, "Providers");
      await update("resource", context);
      return json({ ok: true });
    }
    else if (!reset && inbound === "2" && context.viewing_main_menu) {
      const {data:appointments}=await db.from("appointments").select("id,starts_at,status,service_id,location_id,resource_id,service:organization_services(id,name,duration_minutes),location:business_locations(id,name,timezone),resource:booking_resources(id,name,timezone)")
        .eq("organization_id",message.organization_id).or(`customer_phone.eq.${contactPhone},booking_contact_phone.eq.${contactPhone}`)
        .gt("starts_at",new Date().toISOString()).in("status",["pending","confirmed","rescheduling_required"]).order("starts_at").limit(10);
      if(!appointments?.length){await send("No upcoming appointment was found for this WhatsApp number. Reply MENU to book or 9 for clinic assistance.");await update("welcome",identityContext());return json({ok:true});}
      context={...identityContext(),manageable_appointments:appointments};
      const rows=appointments.map((a:any,i:number)=>({id:String(i+1),title:fullAppointment(a.starts_at,chamberTimeZone({location:a.location,resource:a.resource})).slice(0,24),description:`${a.service?.name??"Appointment"} · ${a.location?.name??"Clinic"}`}));
      await sendList(`Choose an appointment to manage:\n${appointments.map((a:any,i:number)=>`${i+1}. ${a.service?.name??"Appointment"} · ${fullAppointment(a.starts_at,chamberTimeZone({location:a.location,resource:a.resource}))}`).join("\n")}`,"Choose booking",rows,"Upcoming appointments");
      await update("manage_booking_select",context);return json({ok:true});
    }
    else if (!reset && inbound === "3") { await sendPortalLink("records"); await update("welcome", identityContext()); return json({ ok: true }); }
    else if (!reset && inbound === "4" && context.returning_patient) {
      if (!isRepeatableAppointment(context.last_appointment)) { await send("We could not find a previous appointment that can be repeated. Reply 1 to choose a new appointment or 9 for assistance."); return json({ ok: true }); }
      const previous=context.last_appointment;
      context.service=previous.service;context.location=previous.location;context.resource=previous.resource;
      await sendButtons(`Repeat your last appointment?\n${previous.service.name}\n${previous.location.name}\n${previous.resource.name}\n\n1. Continue and choose a new date\n2. Start a different booking`,[{id:"1",title:"Repeat appointment"},{id:"2",title:"Different booking"}]);
      await update("repeat_confirm",context);return json({ok:true});
    }
    else if (!reset && inbound === "5") { await sendDirectoryBrochure(); await update("welcome",identityContext()); return json({ok:true,directory_brochure:true}); }
    else if (!reset && inbound === "6") { await sendClinicInfo(); await update("welcome",identityContext()); return json({ok:true,clinic_info:true}); }
    else if (!reset && inbound === "7") { await sendFrontDesk(); await update("welcome",identityContext()); return json({ok:true,front_desk:true}); }
    else if (!reset && inbound === "9") { await db.from("conversations").update({ ai_paused: true, paused_at: new Date().toISOString() }).eq("id", message.conversation_id); await send("A clinic team member will assist you here. The automated concierge is now paused."); await update("human", {}); return json({ ok: true }); }
    else {
      const [{ data: clinicProfile }, { data: branches }, { data: depts }, expressSnap] = await Promise.all([
        db.from("onboarding_profiles").select("business_name,clinic_mode,primary_phone").eq("organization_id", message.organization_id).maybeSingle(),
        db.from("business_locations").select("id,name,location_type,address,google_maps_url,google_review_url").eq("organization_id", message.organization_id).eq("active", true).neq("location_type", "chamber").order("created_at"),
        db.from("clinic_departments").select("id,name,description").eq("organization_id", message.organization_id).order("sort_order", { ascending: true }).order("name", { ascending: true }),
        runExpressSnapshot(null, null, null, false),
      ]);
      const clinicName = clinicProfile?.business_name || expressSnap?.clinic_name || "the clinic";
      context.welcome_choice_shown = true;
      delete context.viewing_main_menu;
      if (expressSnap?.date_options) context.date_options = expressSnap.date_options;
      if (expressSnap?.patient) context.patient_profile = { ...(context.patient_profile || {}), ...expressSnap.patient };

      const qrBranch = extractBranchQrTrigger(inbound, branches ?? []);
      if (qrBranch) {
        context.flow_branch_id = qrBranch.id;
        context.campus_location = qrBranch;
      }

      const symMatch = !reset ? detectSymptomDepartment(inbound, depts ?? []) : null;
      if (symMatch) {
        context.flow_department_id = symMatch.department.id;
        context.preselected_department = symMatch.department;
      }

      const flowToken = crypto.randomUUID().replaceAll("-", "");
      context.flow_token = flowToken;
      await update("welcome", context);

      // Try Native WhatsApp Flow when published cleanly on Meta; otherwise launch True 3-Tap Flash Booking directly on "Hi"
      const flowStatus = String(settings.whatsapp_flow_status || "").toLowerCase();
      if (settings.whatsapp_flow_id && flowStatus === "published") {
        if (symMatch) {
          const emergencyPrefix = symMatch.emergency
            ? "⚠️ *If this is a medical emergency, please visit the nearest hospital emergency desk or call 112 immediately.*\n\n"
            : "";
          const symBody = `${emergencyPrefix}Based on your message, our *${symMatch.department.name}* department is the best fit at ${clinicName}${qrBranch ? ` (${qrBranch.name})` : ""}.\n\nTap below to book the earliest available specialist or speak with Reception:`;
          await sendFlowOrButtons(
            symBody,
            "⚡ Express Book",
            flowToken,
            [
              { id: "quick_booking", title: `⚡ Book ${symMatch.department.name}`.slice(0, 20) },
              { id: "9", title: "Talk to Reception" },
            ],
            "Reply MENU anytime"
          );
          return json({ ok: true, symptom_triage: symMatch.department.name, emergency: symMatch.emergency });
        }

        const qrHeading = qrBranch
          ? `Welcome to *${qrBranch.name}*.\nTap below to book the earliest available slot:`
          : (depts ?? []).length <= 1
            ? `Welcome to *${clinicName}*.\nTap below to book the earliest available slot:`
            : `Welcome to *${clinicName}*.\nTap below to book, or type your symptom (e.g., chest pain, skin rash) if you aren't sure which department to choose.`;

        await sendFlowOrButtons(
          qrHeading,
          "⚡ Express Book",
          flowToken,
          [
            { id: "quick_booking", title: "⚡ Express Book" },
            { id: "9", title: "Talk to Reception" },
            { id: "main_menu", title: "📋 Main Menu" },
          ],
          "Reply MENU anytime for all clinic services"
        );
        return json({ ok: true, welcome_flow_cta: true, qr_branch: qrBranch?.name ?? null });
      }

      if (expressSnap?.ok) {
        if (!symMatch && !reset && !/^(hi|hello|hey|hii|hy|namaste|good\s+(morning|afternoon|evening)|start|menu|book)$/i.test(inbound.trim())) {
          const docMatches = searchDoctorsByPartialName(inbound, expressSnap.doctors ?? []);
          if (docMatches.length > 0) {
            context.is_quick_booking = true;
            if (expressSnap.date_options) context.date_options = expressSnap.date_options;
            const slotSnap = await runExpressSnapshot(null, null, null, true);
            const matchedWithSlots = searchDoctorsByPartialName(inbound, slotSnap?.doctors ?? []);
            return await sendExpressDoctorList(matchedWithSlots.length > 0 ? matchedWithSlots : docMatches, "Doctor Search", 0, true);
          }
        }
        return await launchFlashEntry(expressSnap, clinicName, qrBranch, symMatch);
      }

      await sendFlowOrButtons(
        `Welcome to *${clinicName}*.\nTap below to book the earliest available slot:`,
        "⚡ Express Book",
        flowToken,
        [
          { id: "quick_booking", title: "⚡ Express Book" },
          { id: "9", title: "Talk to Reception" },
          { id: "main_menu", title: "📋 Main Menu" },
        ],
        "Reply MENU anytime for all clinic services"
      );
      return json({ ok: true, welcome_options: true, qr_branch: qrBranch?.name ?? null });
    }
  }

  if(state==="manage_booking_select"){
    const selected=context.manageable_appointments?.[choice(inbound)];
    if(!selected){await send("Please choose a valid appointment number.");return json({ok:true});}
    context.managed_appointment=selected;delete context.manageable_appointments;
    await sendButtons(`${selected.service?.name??"Appointment"}\n${fullAppointment(selected.starts_at,chamberTimeZone({location:selected.location,resource:selected.resource}))}\n${selected.location?.name??"Clinic"}\n\nWhat would you like to do?`,[{id:"1",title:"Reschedule"},{id:"2",title:"Cancel booking"},{id:"3",title:"Back to menu"}]);
    await update("manage_booking_action",context);return json({ok:true});
  }

  if(state==="manage_booking_action"){
    if(inbound==="3"){await update("welcome",identityContext());await send("Reply MENU to open patient services.");return json({ok:true});}
    if(inbound==="2"){await sendButtons("Cancel this appointment? This action cannot be undone.",[{id:"1",title:"Confirm cancel"},{id:"2",title:"Keep booking"}]);await update("manage_cancel_confirm",context);return json({ok:true});}
    if(inbound==="1"){
      context.dates=nextSevenDates();
      const rows=context.dates.map((x:string,i:number)=>({id:String(i+1),title:fullDate(x,chamberTimeZone({location:context.managed_appointment.location,resource:context.managed_appointment.resource}))}));
      await sendList(`Choose a new date:\n${rows.map((x:any)=>`${x.id}. ${x.title}`).join("\n")}`,"Choose date",rows,"Available dates");await update("manage_reschedule_date",context);return json({ok:true});
    }
    await send("Reply 1 to reschedule, 2 to cancel, or 3 for the menu.");return json({ok:true});
  }

  if(state==="manage_cancel_confirm"){
    if(inbound==="2"){await send("Your appointment remains confirmed. Reply MENU for patient services.");await update("welcome",identityContext());return json({ok:true});}
    if(inbound!=="1"){await send("Reply 1 to confirm cancellation or 2 to keep the booking.");return json({ok:true});}
    const {data:cancelRes,error}=await db.rpc("manage_whatsapp_appointment",{p_organization_id:message.organization_id,p_conversation_id:message.conversation_id,p_contact_address:message.contact_address,p_appointment_id:context.managed_appointment.id,p_action:"cancel",p_starts_at:null});
    if(error){
      const errText = /4 hours/i.test(error.message || "")
        ? "Online-paid appointments can only be auto-cancelled up to 4 hours before your scheduled slot.\n\nReply 9 to speak with our clinic desk."
        : "We could not cancel that appointment safely. Reply 9 for clinic assistance.";
      await send(errText);
      return json({ok:false,error:error.message});
    }
    const appOrigin = getSiteBaseUrl(settings);
    runInBackground(
      postInternalNextApi(
        appOrigin,
        "/api/bookings/refund-trigger",
        message.organization_id,
        context.managed_appointment.id
      )
    );
    const refAmtRs = cancelRes?.refund_required ? Math.max(0, Math.round(Number(cancelRes.refund_amount_paise ?? 0) / 100)) : 0;
    const refundNote = cancelRes?.refund_required
      ? `\n\nYour refund${refAmtRs > 0 ? ` of ${refAmtRs}/-` : ""} has been initiated automatically and will reflect in 3–5 bank days.`
      : "";
    await send(`Your appointment has been cancelled.${refundNote}\n\nReply MENU whenever you need another booking.`);
    await update("welcome",identityContext());
    return json({ok:true,cancelled:true,refund_required:Boolean(cancelRes?.refund_required)});
  }

  if(state==="manage_reschedule_date"){
    const date=context.dates?.[choice(inbound)];if(!date){await send("Please choose a valid date number.");return json({ok:true});}
    const a=context.managed_appointment;
    const {data:page}=await db.from("booking_pages").select("slug").eq("organization_id",message.organization_id).eq("active",true).maybeSingle();
    const {data:slots}=await db.rpc("get_public_booking_slots",{p_slug:page?.slug,p_service_id:a.service_id,p_location_id:a.location_id,p_resource_id:a.resource_id,p_date:date});
    context.date=date;context.slots=slots??[];context.service=a.service;context.location=a.location;context.resource=a.resource;
    if(!context.slots.length){await send("No free slots remain on that date. Reply MENU and choose My bookings again.");await update("welcome",identityContext());return json({ok:true});}
    context.slot_page=await sendSlotPage(context.slots,0);await update("manage_reschedule_slot",context);return json({ok:true});
  }

  if(state==="manage_reschedule_slot"){
    if(inbound==="slots_next"||inbound==="slots_prev"){context.slot_page=await sendSlotPage(context.slots,(context.slot_page??0)+(inbound==="slots_next"?1:-1));await update("manage_reschedule_slot",context);return json({ok:true});}
    const slot=context.slots?.[choice(inbound)];if(!slot){await send("Please choose a valid available time.");return json({ok:true});}
    const {error}=await db.rpc("manage_whatsapp_appointment",{p_organization_id:message.organization_id,p_conversation_id:message.conversation_id,p_contact_address:message.contact_address,p_appointment_id:context.managed_appointment.id,p_action:"reschedule",p_starts_at:slot.starts_at});
    if(error){await send(error.message.includes("just booked")?"That time was just booked. Reply MENU and choose another slot.":"We could not reschedule safely. Reply 9 for clinic assistance.");return json({ok:false,error:error.message});}
    runInBackground(
      postInternalNextApi(
        getSiteBaseUrl(settings),
        "/api/appointments/notify-booking",
        message.organization_id,
        String(context.managed_appointment.id),
        { action: "rescheduled" }
      )
    );
    await send(`Your appointment is rescheduled to ${fullAppointment(slot.starts_at,chamberTimeZone({location:context.managed_appointment.location,resource:context.managed_appointment.resource}))}. Reply MENU for patient services.`);await update("welcome",identityContext());return json({ok:true});
  }

  if(state==="repeat_confirm"){
    if(inbound==="2"){context={returning_patient:context.returning_patient,patient_profile:context.patient_profile,last_appointment:context.last_appointment};state="service";}
    else if(inbound==="1"){
      const {data:assignment}=await db.from("provider_location_assignments").select("id").eq("organization_id",message.organization_id).eq("location_id",context.location.id).eq("resource_id",context.resource.id).eq("active",true).limit(1).maybeSingle();
      const {data:service}=await db.from("organization_services").select("id").eq("id",context.service.id).eq("organization_id",message.organization_id).eq("active",true).eq("booking_enabled",true).maybeSingle();
      if(!assignment||!service){await send("That previous clinic setup is no longer bookable. Reply 1 to choose a new appointment.");await update("welcome",context);return json({ok:true});}
      let {data:page}=await db.from("booking_pages").select("slug").eq("organization_id",message.organization_id).eq("active",true).maybeSingle();
      context.slug=page?.slug;

      const { data: rules } = await db.from("availability_rules").select("weekday").eq("organization_id", message.organization_id).eq("resource_id", context.resource.id).eq("active", true);
      const activeWeekdays = new Set((rules ?? []).map((r: any) => Number(r.weekday)));
      const timeZone = chamberTimeZone(context);
      context.dates = nextWorkingDates(activeWeekdays, 7, timeZone);
      const rows = context.dates.map((x: string, i: number) => ({ id: String(i + 1), title: fullDate(x, timeZone).slice(0, 24) }));
      await sendList(`Choose a new date for ${context.service.name}:\n${rows.map((x: any) => `${x.id}. ${x.title}`).join("\n")}`, "Choose date", rows, "Available dates");
      await update("date", context);
      return json({ ok: true, returning_patient: true });
    } else {await send("Reply 1 to repeat the appointment or 2 to choose something different.");return json({ok:true});}
  }

  if (state === "booking_mode") {
    const isQuick = inbound === "quick_booking" || inbound === "1" || inbound.toLowerCase().includes("quick");
    context.is_quick_booking = isQuick;
    const { data: depts } = await db.from("clinic_departments").select("id,name,description,sort_order").eq("organization_id", message.organization_id).order("sort_order", { ascending: true }).order("name", { ascending: true });
    if (depts && depts.length > 0) {
      context.departments = depts;
      context.dept_page = await sendDepartmentPage(depts, 0);
      await update("department", context);
      return json({ ok: true, multi_doctor: true, quick: isQuick });
    }
  }

  if (state === "service") {
    const { data: services } = await db.from("organization_services").select("id,name,duration_minutes,price_paise").eq("organization_id", message.organization_id).eq("active", true).eq("booking_enabled", true).order("name");
    if (!context.services) { context.services = services ?? []; const body=`Choose a service:\n${context.services.map((x:any,i:number)=>`${i+1}. ${x.name} · ${x.duration_minutes} min`).join("\n")}`; await sendList(body,"Choose service",context.services.map((x:any,i:number)=>({id:String(i+1),title:x.name,description:`${x.duration_minutes} min`})),"Services"); await update("service", context); return json({ ok: true }); }
    const selected = context.services[choice(inbound)];
    if (!selected) { await send("Please reply with a valid service number."); return json({ ok: true }); }
    context.service = selected; delete context.services;

    const [{ data: locations }, { data: profile }] = await Promise.all([
      db.from("business_locations").select("id,name,location_type,address,timezone").eq("organization_id", message.organization_id).eq("active", true).order("created_at"),
      db.from("onboarding_profiles").select("clinic_mode,business_name").eq("organization_id", message.organization_id).maybeSingle(),
    ]);

    const activeLocations = locations ?? [];
    const activeBranches = activeLocations.filter((loc: any) => loc.location_type !== "chamber");
    const branchChoices = activeBranches.length > 0 ? activeBranches : [];
    const distinctAddresses = new Set(branchChoices.map((loc: any) => {
      const addr = loc.address;
      return typeof addr === "object" && addr ? `${addr.line1 || ""}|${addr.city || ""}`.toLowerCase().trim() : String(addr || "").toLowerCase().trim();
    }));
    const isSingleCampus = branchChoices.length <= 1 || (branchChoices.length === 2 && distinctAddresses.size === 1 && !distinctAddresses.values().next().value);

    if (!isSingleCampus) {
      context.locations = branchChoices;
      const body = `Choose a clinic branch:\n${branchChoices.map((x: any, i: number) => `${i + 1}. ${x.name}${addressText(x.address) ? ` — ${addressText(x.address)}` : ""}`).join("\n")}`;
      await sendList(body, "Choose branch", branchChoices.map((x: any, i: number) => ({ id: String(i + 1), title: x.name.slice(0, 24), description: addressText(x.address).slice(0, 72) })), "Branches");
      await update("location", context);
      return json({ ok: true });
    }

    if (profile?.clinic_mode==="multi_doctor_clinic") {
      const { data: depts } = await db.from("clinic_departments").select("id,name,description,sort_order").eq("organization_id", message.organization_id).order("sort_order", { ascending: true }).order("name", { ascending: true });
      if (depts && depts.length > 0) {
        context.departments = depts;
        context.dept_page = await sendDepartmentPage(depts, 0);
        await update("department",context);
        return json({ ok: true, multi_doctor: true });
      }
    }

    const { data: assignments } = await db.from("provider_location_assignments").select("resource_id,location_id,location:business_locations(id,name,address,timezone),resource:booking_resources(id,name,timezone)").eq("organization_id", message.organization_id).eq("active", true);
    const uniqueResources = new Map<string, any>();
    for (const a of assignments ?? []) if (a.resource && !uniqueResources.has(a.resource_id)) uniqueResources.set(a.resource_id, a.resource);
    context.resources = [...uniqueResources.values()];
    context.assignments = assignments ?? [];

    const rows = context.resources.map((x: any, i: number) => ({ id: String(i + 1), title: x.name.slice(0, 24) }));
    await sendList(`Choose a doctor/provider:\n${context.resources.map((x: any, i: number) => `${i + 1}. ${x.name}`).join("\n")}`, "Choose doctor", rows, "Providers");
    await update("resource", context);
    return json({ ok: true });
  }

  if (state === "location") {
    if (inbound === "main_menu" || lower === "main menu" || lower === "menu / reception") {
      delete context.flash_branches;
      delete context.locations;
      return await openMainMenu();
    }
    if (inbound === "9" || lower === "talk to reception") {
      await db.from("conversations").update({ ai_paused: true, paused_at: new Date().toISOString() }).eq("id", message.conversation_id);
      await send("A clinic team member will assist you here. The automated concierge is now paused.");
      await update("human", {});
      return json({ ok: true });
    }

    const branchList: any[] = Array.isArray(context.flash_branches) && context.flash_branches.length
      ? context.flash_branches
      : (Array.isArray(context.locations) ? context.locations : []);
    let selected: any = null;
    if (inbound.startsWith("flash_branch_")) {
      selected = branchList[Number(inbound.replace("flash_branch_", ""))];
    } else {
      selected = branchList[choice(inbound)] || branchList.find((b: any) =>
        String(b.name || "").toLowerCase().includes(lower) ||
        compactBranchButtonTitle(b.name, context.clinic_name || "").toLowerCase() === lower
      );
    }
    if (!selected) {
      if (inbound.trim().length >= 3) {
        const docSnap = await runExpressSnapshot(null, null, null, true);
        const docMatches = searchDoctorsByPartialName(inbound, docSnap?.doctors ?? []);
        if (docMatches.length > 0) {
          context.is_quick_booking = true;
          if (docSnap?.date_options) context.date_options = docSnap.date_options;
          return await sendExpressDoctorList(docMatches, "Doctor Search", 0, true);
        }
      }
      await send("Please tap a valid branch button or reply with the branch number.");
      return json({ ok: true });
    }
    context.campus_location = selected;
    context.location = selected;
    delete context.locations;
    delete context.flash_branches;

    if (context.is_quick_booking) {
      return await advanceAfterDateSelection(null, false);
    }

    const [{data:directAssignments},{data:profile}]=await Promise.all([
      db.from("provider_location_assignments").select("resource_id,location_id,location:business_locations(id,name,location_type,address,timezone),resource:booking_resources(id,name,timezone)").eq("organization_id",message.organization_id).eq("location_id",selected.id).eq("active",true),
      db.from("onboarding_profiles").select("clinic_mode").eq("organization_id",message.organization_id).maybeSingle(),
    ]);
    let assignments = directAssignments ?? [];
    if (assignments.length === 0) {
      // Multi-branch clinics with CSV-imported OPD chambers assign doctors to 'chamber' locations.
      const { data: allAssigns } = await db
        .from("provider_location_assignments")
        .select("resource_id,location_id,location:business_locations(id,name,location_type,address,timezone),resource:booking_resources(id,name,timezone)")
        .eq("organization_id", message.organization_id)
        .eq("active", true);
      const chamberAssigns = (allAssigns ?? []).filter((a: any) => a.location?.location_type === "chamber");
      assignments = chamberAssigns.length > 0 ? chamberAssigns : (allAssigns ?? []);
    }
    context.assignments = assignments;
    const resourceIds = [...new Set(assignments.map((x: any) => x.resource_id))];

    if (profile?.clinic_mode==="multi_doctor_clinic") {
      const { data: links } = resourceIds.length
        ? await db.from("provider_departments").select("department_id,resource_id,department:clinic_departments(id,name,description,sort_order)").eq("organization_id", message.organization_id).in("resource_id", resourceIds)
        : { data: [] };
      const departments = [...new Map<string, any>((links ?? []).map((link: any) => [link.department_id, link.department])).values()].filter(Boolean).sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));
      if (departments.length) {
        context.departments = departments;
        context.dept_page = await sendDepartmentPage(departments, 0);
        await update("department",context);
        return json({ ok: true, multi_doctor: true });
      }
    }

    const uniqueResources = new Map<string, any>();
    for (const a of assignments) if (a.resource && !uniqueResources.has(a.resource_id)) uniqueResources.set(a.resource_id, a.resource);
    context.resources = [...uniqueResources.values()];
    if (context.resources.length === 0) {
      await send("No active doctor schedule is mapped to this branch yet. Reply MENU to start again or 9 for clinic assistance.");
      await update("welcome", identityContext());
      return json({ ok: true });
    }
    const rows = context.resources.slice(0, 10).map((x: any, i: number) => ({ id: String(i + 1), title: x.name.slice(0, 24) }));
    await sendList(`Choose a doctor/provider:\n${context.resources.slice(0, 10).map((x: any, i: number) => `${i + 1}. ${x.name}`).join("\n")}`, "Choose doctor", rows, "Providers");
    await update("resource", context);
    return json({ ok: true });
  }

  if (state === "solo_date" || state === "express_date") {
    if (inbound === "main_menu" || lower === "main menu") {
      return await openMainMenu();
    }

    if (inbound === "9" || lower === "talk to reception") {
      await db.from("conversations").update({ ai_paused: true, paused_at: new Date().toISOString() }).eq("id", message.conversation_id);
      await send("A clinic team member will assist you here. The automated concierge is now paused.");
      await update("human", {});
      return json({ ok: true });
    }

    if (inbound === "express_other_date" || inbound === "solo_date_other" || lower === "other" || lower === "other date") {
      return await sendExpressWeekPicker(state === "solo_date");
    }

    const opts: any[] = Array.isArray(context.date_options) ? context.date_options : [];
    let pickedDate: string | null = null;
    if (inbound === "express_today" || inbound === "solo_date_today" || lower === "today" || inbound === "1") {
      pickedDate = opts[0]?.date || new Date().toISOString().slice(0, 10);
    } else if (inbound === "express_tomorrow" || inbound === "solo_date_tomorrow" || lower === "tomorrow" || inbound === "2") {
      pickedDate = opts[1]?.date || new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    } else if (inbound.startsWith("express_week_")) {
      pickedDate = inbound.replace("express_week_", "").trim();
    } else {
      const weekDates = opts.slice(2, 9).map((d: any) => d.date);
      pickedDate = matchDateChoice(inbound, weekDates.length ? weekDates : opts.map((d: any) => d.date));
    }

    if (!pickedDate || !/^\d{4}-\d{2}-\d{2}$/.test(pickedDate)) {
      await send("Please tap Today, Tomorrow, or choose a valid date from the list.");
      return json({ ok: true });
    }

    return await advanceAfterDateSelection(pickedDate);
  }

  if (state === "department") {
    if (inbound === "main_menu" || lower === "main menu") {
      return await openMainMenu();
    }
    if (inbound === "9" || lower === "talk to reception") {
      await db.from("conversations").update({ ai_paused: true, paused_at: new Date().toISOString() }).eq("id", message.conversation_id);
      await send("A clinic team member will assist you here. The automated concierge is now paused.");
      await update("human", {});
      return json({ ok: true });
    }
    if (inbound === "exp_change_date") {
      return await sendExpressDatePicker();
    }
    if (inbound === "dept_next" || inbound === "dept_prev") {
      const delta = inbound === "dept_next" ? 1 : -1;
      const dateOpt = context.target_date ? (context.date_options || []).find((d: any) => d.date === context.target_date) : null;
      context.dept_page = await sendDepartmentPage(
        context.departments,
        Math.max(0, Number(context.dept_page ?? 0) + delta),
        {
          showChangeDate: Boolean(context.is_quick_booking),
          branchName: context.campus_location?.name || context.clinic_name,
          dateLabel: context.target_date ? (dateOpt?.label || context.target_date) : "Earliest Open",
        }
      );
      await update("department", context);
      return json({ ok: true, dept_page: context.dept_page });
    }

    const department = matchDepartmentChoice(inbound, context.departments);
    if (!department) {
      if (inbound.trim().length >= 3) {
        const docSnap = await runExpressSnapshot(context.campus_location?.id || null, null, context.target_date || null, true);
        const docMatches = searchDoctorsByPartialName(inbound, docSnap?.doctors ?? []);
        if (docMatches.length > 0) {
          context.is_quick_booking = true;
          if (docSnap?.date_options) context.date_options = docSnap.date_options;
          return await sendExpressDoctorList(docMatches, "Doctor Search", 0, true);
        }
      }
      await send("Please choose a valid department number or reply with the department name.");
      return json({ ok: true });
    }

    context.department = department;
    delete context.departments;
    delete context.dept_page;

    if (context.is_quick_booking) {
      const snap = await runExpressSnapshot(
        context.campus_location?.id || null,
        department.id,
        context.target_date || null
      );
      const deptDoctors: any[] = Array.isArray(snap?.doctors) ? snap.doctors : [];
      if (deptDoctors.length === 0) {
        return await sendExpressDatePicker(
          `No open slots remain in *${department.name}* for that date.\nPlease pick another date:`
        );
      }
      return await sendExpressDoctorList(deptDoctors, department.name, 0, true);
    }

    const { data: deptLinks } = await db.from("provider_departments").select("department_id,resource_id,resource:booking_resources(id,name,timezone)").eq("organization_id", message.organization_id).eq("department_id", department.id);
    const resources = (deptLinks ?? []).map((l: any) => l.resource).filter(Boolean);
    if (!resources.length) {
      await send(`No doctor is currently bookable in ${department.name}. Reply MENU to choose another department or 9 for clinic assistance.`);
      await update("welcome", identityContext());
      return json({ ok: true });
    }

    const resourceIds = resources.map((r: any) => r.id);
    const { data: assignments } = await db.from("provider_location_assignments").select("resource_id,location_id,location:business_locations(id,name,address,timezone)").eq("organization_id", message.organization_id).in("resource_id", resourceIds).eq("active", true);

    context.resources = resources;
    context.assignments = assignments ?? [];

    if (context.is_quick_booking) {
      context.resource_mode = "any";
      const sent = await sendQuickSlots(resources, `Earliest available slots in ${department.name}`);
      if (sent) return json({ ok: true, quick_booking: true });
    }

    const rows = [
      ...(resources.length > 1 ? [{id:"any_provider",title:"Any available doctor",description:"Earliest suitable availability"}] : []),
      ...resources.map((item: any, index: number) => ({ id: String(index + 1), title: item.name.slice(0, 24) })),
    ];
    await sendList(`Choose a doctor in ${department.name}:\n${resources.length > 1 ? "Any available doctor — earliest suitable availability\n" : ""}${resources.map((item: any, index: number) => `${index + 1}. ${item.name}`).join("\n")}`, "Choose doctor", rows, "Providers");
    await update("resource", context);
    return json({ ok: true });
  }

  if (state === "express_doctor") {
    if (inbound === "main_menu" || lower === "main menu") {
      return await openMainMenu();
    }
    if (inbound === "9" || lower === "talk to reception") {
      await db.from("conversations").update({ ai_paused: true, paused_at: new Date().toISOString() }).eq("id", message.conversation_id);
      await send("A clinic team member will assist you here. The automated concierge is now paused.");
      await update("human", {});
      return json({ ok: true });
    }
    if (inbound === "exp_change_date") {
      return await sendExpressDatePicker();
    }
    if (inbound === "exp_change_dept") {
      return await advanceAfterDateSelection(context.target_date || null, false);
    }
    if (inbound === "exp_doc_next" || inbound === "exp_doc_prev") {
      const delta = inbound === "exp_doc_next" ? 1 : -1;
      return await sendExpressDoctorList(
        context.express_doctors || [],
        context.department?.name || "Doctors",
        Math.max(0, Number(context.express_doc_page ?? 0) + delta),
        Boolean(context.express_doc_show_dept_back)
      );
    }

    const docsList: any[] = Array.isArray(context.express_doctors) ? context.express_doctors : [];
    let matchedDoc: any = null;
    if (inbound.startsWith("exp_doc_")) {
      const idx = Number(inbound.replace("exp_doc_", ""));
      matchedDoc = docsList[idx];
    } else {
      const numIdx = choice(inbound);
      if (numIdx >= 0 && numIdx < docsList.length) {
        matchedDoc = docsList[numIdx];
      } else {
        matchedDoc = docsList.find((d: any) =>
          String(d.doctor_name || "").toLowerCase().includes(lower) ||
          lower.includes(String(d.doctor_name || "").replace(/^dr\.?\s*/i, "").toLowerCase())
        );
      }
    }

    if (!matchedDoc) {
      await send("Please tap a valid doctor from the list to lock the earliest available slot.");
      return json({ ok: true });
    }

    const fallbackDate = context.target_date || new Intl.DateTimeFormat("en-CA", { timeZone: matchedDoc.timezone || "Asia/Kolkata" }).format(new Date(matchedDoc.next_slot_starts_at));
    return await lockExpressDoctorAndPromptNameAge(matchedDoc, fallbackDate);
  }

  if (state === "resource") {
    const anyProvider = inbound === "any_provider" && (context.resources?.length ?? 0) > 1;
    const selected = anyProvider ? null : matchDoctorChoice(inbound, context.resources);
    if (!anyProvider && !selected) {
      await send("Please choose a valid doctor from the list.");
      return json({ ok: true });
    }

    context.resource_mode = anyProvider ? "any" : "specific";
    if (selected) {
      context.resource = selected;
      const assign = context.assignments?.find((a: any) => a.resource_id === selected.id);
      if (assign?.location) context.location = assign.location;
    } else if (anyProvider && !context.location && context.assignments?.length) {
      context.location = context.assignments[0].location;
    }
    if (!anyProvider) delete context.resources;
    delete context.assignments;

    let { data: page } = await db.from("booking_pages").select("slug").eq("organization_id", message.organization_id).eq("active", true).maybeSingle();
    if (!page?.slug) {
      const { data: prof } = await db.from("onboarding_profiles").select("business_name").eq("organization_id", message.organization_id).maybeSingle();
      const fallbackSlug = (prof?.business_name || "clinic").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "clinic";
      const { data: createdPage } = await db.from("booking_pages").upsert({
        organization_id: message.organization_id,
        slug: fallbackSlug,
        headline: prof?.business_name || "Clinic Appointments",
        description: "Official Online & WhatsApp Booking Page",
        accent_color: "#087fb9",
        active: true,
      }, { onConflict: "organization_id" }).select("slug").single();
      page = createdPage;
    }
    context.slug = page?.slug;

    const activeWeekdays = new Set<number>();
    if (context.resource_mode === "any") {
      const resIds = (context.resources ?? []).map((r: any) => r.id);
      const { data: rules } = await db.from("availability_rules").select("weekday").eq("organization_id", message.organization_id).in("resource_id", resIds).eq("active", true);
      for (const r of rules ?? []) activeWeekdays.add(Number(r.weekday));
    } else if (context.resource?.id) {
      const { data: rules } = await db.from("availability_rules").select("weekday").eq("organization_id", message.organization_id).eq("resource_id", context.resource.id).eq("active", true);
      for (const r of rules ?? []) activeWeekdays.add(Number(r.weekday));
    }

    const timeZone = chamberTimeZone(context);
    context.dates = nextWorkingDates(activeWeekdays, 7, timeZone);

    const rows = context.dates.map((x: string, i: number) => ({ id: String(i + 1), title: fullDate(x, timeZone).slice(0, 24) }));
    const providerName = context.resource?.name ?? `doctors in ${context.department?.name ?? "the clinic"}`;
    await sendList(`Choose a date for ${providerName}:\n${rows.map((x: any) => `${x.id}. ${x.title}`).join("\n")}`, "Choose date", rows, "Available dates");
    await update("date", context);
    return json({ ok: true });
  }

  if (state === "date") {
    const timeZone = chamberTimeZone(context);
    const date = matchDateChoice(inbound, context.dates, timeZone);
    if (!date) {
      await send("Please reply with a valid date from the list.");
      return json({ ok: true });
    }

    let slots: any[] = [];
    if (context.resource_mode === "any") {
      const results = await Promise.all((context.resources ?? []).map(async (resource: any) => {
        const { data } = await db.rpc("get_public_booking_slots", {
          p_slug: context.slug,
          p_service_id: context.service.id,
          p_location_id: context.location?.id,
          p_resource_id: resource.id,
          p_date: date,
        });
        return (data ?? []).map((slot: any) => ({ ...slot, resource_id: resource.id }));
      }));
      slots = results.flat().sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at))
        .filter((slot: any, index: number, all: any[]) => index === all.findIndex((candidate: any) => candidate.starts_at === slot.starts_at));
    } else {
      const result = await db.rpc("get_public_booking_slots", {
        p_slug: context.slug,
        p_service_id: context.service.id,
        p_location_id: context.location?.id,
        p_resource_id: context.resource.id,
        p_date: date,
      });
      slots = result.data ?? [];
    }

    context.date = date;
    context.slots = slots;

    if (!context.slots.length) {
      const rows = (context.dates ?? []).map((x: string, i: number) => ({
        id: String(i + 1),
        title: fullDate(x, timeZone).slice(0, 24),
      }));
      await sendList(
        `No free slots remain for ${fullDate(date, timeZone)}.\n\nPlease choose another date for ${context.resource?.name ?? "your appointment"}:\n${rows.map((x: any) => `${x.id}. ${x.title}`).join("\n")}`,
        "Choose date",
        rows,
        "Available dates"
      );
      // Stay on "date" state so user can pick another date!
      await update("date", context);
      return json({ ok: true, no_slots: true });
    }

    context.slot_page = await sendSlotPage(context.slots, 0);
    await update("slot", context);
    return json({ ok: true });
  }

  if (state === "slot") {
    const timeZone = chamberTimeZone(context);

    if (inbound === "choose_custom_date" || inbound === "choose_other_date") {
      const rows = (context.dates ?? []).map((x: string, i: number) => ({
        id: String(i + 1),
        title: fullDate(x, timeZone).slice(0, 24),
      }));
      await sendList(`Choose a date for ${context.resource?.name ?? "your appointment"}:\n${rows.map((x: any) => `${x.id}. ${x.title}`).join("\n")}`, "Choose date", rows, "Available dates");
      await update("date", context);
      return json({ ok: true });
    }

    if (inbound === "slots_next" || inbound === "slots_prev") {
      const delta = inbound === "slots_next" ? 1 : -1;
      context.slot_page = await sendSlotPage(context.slots, Number(context.slot_page ?? 0) + delta);
      await update("slot", context);
      return json({ ok: true, slot_page: context.slot_page });
    }

    let slot: any = null;
    if (inbound.startsWith("quick_slot_")) {
      const qIdx = Number(inbound.replace("quick_slot_", ""));
      slot = context.slots?.[qIdx];
    } else {
      slot = context.slots?.[choice(inbound)] ?? context.slots?.find((s: any) => slotTime(s, timeZone).toLowerCase() === inbound.toLowerCase().trim());
    }

    if (!slot) {
      await send("Please reply with a valid time number or time from the list.");
      return json({ ok: true });
    }

    context.slot = slot;
    if (slot.date) context.date = slot.date;
    if (context.resource_mode === "any" || !context.resource) {
      context.resource=context.resources?.find((item: any) => item.id === slot.resource_id);
      if (!context.resource && slot.resource_id) {
        context.resource = { id: slot.resource_id, name: slot.resource_name || "Doctor" };
      }
      if (!context.resource) {
        await send("That doctor is no longer available. Reply MENU and choose another time.");
        await update("welcome", identityContext());
        return json({ ok: true });
      }
      delete context.resources;
    }
    if (slot.location_id) {
      context.location = {
        id: slot.location_id,
        name: slot.location_name || context.location?.name || "Clinic Chamber",
      };
    }
    delete context.slots;
    delete context.slot_page;

    if (context.is_quick_booking) {
      const docFeePaise = await getConsultationFee(context.resource?.id, context.location?.id, context.service?.id);
      context.fee_paise = docFeePaise;

      const [{ data: gw }, { data: visitingLink }, { data: assignRow }] = await Promise.all([
        db.from("payment_gateway_connections").select("id,provider,status").eq("organization_id", message.organization_id).in("status", ["live", "test", "connected"]).limit(1).maybeSingle(),
        db.from("doctor_clinic_links").select("payment_mode").eq("organization_id", message.organization_id).eq("resource_id", context.resource?.id).eq("status", "active").maybeSingle(),
        db.from("provider_location_assignments").select("id").eq("organization_id", message.organization_id).eq("resource_id", context.resource?.id).eq("location_id", context.location?.id).eq("active", true).maybeSingle(),
      ]);
      const { data: plsPay } = assignRow?.id
        ? await db.from("provider_location_services").select("allowed_payment_modes,payment_mode,price_paise,deposit_paise").eq("organization_id", message.organization_id).eq("assignment_id", assignRow.id).eq("service_id", context.service?.id).eq("active", true).maybeSingle()
        : { data: null };
      const rawModes = (plsPay?.allowed_payment_modes ?? [plsPay?.payment_mode || "pay_at_location"]).filter((m: string) => supportedPaymentModes.includes(m as any));
      const canUseOnline = Boolean(gw?.id) && visitingLink?.payment_mode !== "pay_at_clinic" && docFeePaise > 0;
      const resolvedModes = [...new Set(rawModes.filter((m: string) => m === "pay_at_location" || canUseOnline))];
      context.quick_payment_modes = resolvedModes.length ? resolvedModes : ["pay_at_location"];
      return await sendOptionBNameAgePrompt(false);
    }

    const body = "Who is this appointment for?\n1. Myself\n2. Child\n3. Parent\n4. Spouse\n5. Other family member / dependant\n\nOr reply with the patient's full name:";
    await sendList(body, "Choose patient", [
      { id: "1", title: "Myself" },
      { id: "2", title: "Child" },
      { id: "3", title: "Parent" },
      { id: "4", title: "Spouse" },
      { id: "5", title: "Other dependant" },
    ], "Patient");
    await update("relationship", context);
    return json({ ok: true });
  }

  if (state === "quick_name") {
    if (inbound === "confirm_saved_profile" && context.patient_profile?.full_name) {
      context.patient_name = String(context.patient_profile.full_name).trim();
      context.patient_age = typeof context.patient_profile.age === "number" ? context.patient_profile.age : null;
      return await completeQuickBooking();
    }

    if (inbound === "edit_name_age") {
      return await sendOptionBNameAgePrompt(true);
    }

    if (inbound === "use_wa_profile_name" && isCleanWaName(context.patient_profile?.whatsapp_name)) {
      const waName = String(context.patient_profile.whatsapp_name).trim();
      context.pending_patient_name = waName;
      await sendButtons(
        `Patient: *${waName}*\n\nNow please reply with the patient's *Age in years* (e.g. \`34\`) to confirm booking:`,
        [{ id: "skip_age", title: "Skip Age" }],
        "Or type any different Name, Age (e.g. Anita Sen, 29)"
      );
      await update("quick_age", context);
      return json({ ok: true, option_b_age_prompt: true });
    }

    const parsed = parseNameAndAge(inbound);
    if (!parsed.name) {
      await send("Please reply with *Patient Full Name & Age* together (e.g. `Rahul Sen, 34`).");
      return json({ ok: true });
    }

    if (parsed.age !== null) {
      context.patient_name = parsed.name;
      context.patient_age = parsed.age;
      return await completeQuickBooking();
    }

    context.pending_patient_name = parsed.name;
    await sendButtons(
      `Patient: *${parsed.name}*\n\nPlease reply with the patient's *Age in years* (e.g. \`34\`) to confirm booking:`,
      [{ id: "skip_age", title: "Skip Age" }],
      "Reply with a number like 34 or tap Skip Age"
    );
    await update("quick_age", context);
    return json({ ok: true, option_b_age_followup: true });
  }

  if (state === "quick_age") {
    if (inbound === "skip_age") {
      context.patient_name = context.pending_patient_name || context.patient_profile?.full_name || "Patient";
      context.patient_age = null;
      delete context.pending_patient_name;
      return await completeQuickBooking();
    }

    const parsed = parseNameAndAge(inbound);
    if (parsed.name && parsed.age !== null) {
      context.patient_name = parsed.name;
      context.patient_age = parsed.age;
      delete context.pending_patient_name;
      return await completeQuickBooking();
    }
    if (parsed.age !== null) {
      context.patient_name = context.pending_patient_name || context.patient_profile?.full_name || "Patient";
      context.patient_age = parsed.age;
      delete context.pending_patient_name;
      return await completeQuickBooking();
    }
    if (parsed.name) {
      context.pending_patient_name = parsed.name;
      await sendButtons(
        `Updated patient name to *${parsed.name}*.\nNow please reply with their *Age in years* (e.g. \`34\`):`,
        [{ id: "skip_age", title: "Skip Age" }],
        "Reply with a number like 34 or tap Skip Age"
      );
      await update("quick_age", context);
      return json({ ok: true });
    }

    await send("Please reply with the patient's *Age in years* (e.g. `34`), or tap Skip Age.");
    return json({ ok: true });
  }

  if (state === "relationship") {
    const selected = relationshipForChoice(inbound);
    if (!selected) {
      if (inbound.trim().length >= 2 && !/^\d+$/.test(inbound.trim())) {
        context.patient_relationship = "self";
        context.booking_contact_phone = digits(message.contact_address);
        context.patient_name = inbound.trim();
        context.booking_contact_name = inbound.trim();
        context.patient_phone = context.booking_contact_phone;
        const doctorLabel = context.resource?.name ?? "Doctor";
        const deptLabel = context.department?.name ? ` (${context.department.name})` : "";
        const locLabel = context.location?.name ? `\nLocation: ${context.location.name}` : "";
        await sendButtons(`Confirm this booking?\nPatient: ${context.patient_name}\nDoctor: ${doctorLabel}${deptLabel}${locLabel}\nTime: ${fullAppointment(context.slot.starts_at,chamberTimeZone(context))}\n\nReply 1 to confirm or 2 to cancel.`, [{ id: "1", title: "Confirm booking" }, { id: "2", title: "Cancel" }]);
        await update("confirm", context);
        return json({ ok: true, quick_name: true });
      }
      await send("Please reply with a number from 1 to 5, or reply with the patient’s full name.");
      return json({ ok: true });
    }
    context.patient_relationship = selected;
    context.booking_contact_phone = digits(message.contact_address);
    await send(selected === "self" ? "What is your full name?" : "What is the patient’s full name?");
    await update("name", context);
    return json({ ok: true });
  }

  if (state === "name") {
    if (inbound.length < 2) { await send("Please enter the patient’s full name."); return json({ ok: true }); }
    context.patient_name = inbound;
    if (context.patient_relationship === "self") {
      context.booking_contact_name = inbound;
      context.patient_phone = context.booking_contact_phone;
      const doctorLabel = context.resource?.name ?? "Doctor";
      const deptLabel = context.department?.name ? ` (${context.department.name})` : "";
      const locLabel = context.location?.name ? `\nLocation: ${context.location.name}` : "";
      await sendButtons(`Confirm this booking?\nPatient: ${context.patient_name}\nDoctor: ${doctorLabel}${deptLabel}${locLabel}\nTime: ${fullAppointment(context.slot.starts_at,chamberTimeZone(context))}\n\nReply 1 to confirm or 2 to cancel.`, [{ id: "1", title: "Confirm booking" }, { id: "2", title: "Cancel" }]);
      await update("confirm", context);
      return json({ ok: true });
    }
    await send("What is your name as the parent, guardian or booking contact?");
    await update("guardian_name", context);
    return json({ ok: true });
  }

  if (state === "guardian_name") {
    if (inbound.length < 2) { await send("Please enter the booking contact’s full name."); return json({ ok: true }); }
    context.booking_contact_name = inbound;
    context.patient_phone = context.booking_contact_phone;
    await sendButtons(`Confirm this booking?\nPatient: ${context.patient_name}\nBooked by: ${context.booking_contact_name} (${context.patient_relationship})\n${context.service.name}\n${context.location?.name ?? "Clinic"}\n${context.resource.name}\n${fullAppointment(context.slot.starts_at,chamberTimeZone(context))}\n\nReply 1 to confirm or 2 to cancel.`, [{ id: "1", title: "Confirm booking" }, { id: "2", title: "Cancel" }]);
    await update("confirm", context);
    return json({ ok: true });
  }
  if (state === "confirm") {
    if (inbound === "2") { await send("Booking cancelled. Reply MENU whenever you want to start again."); await update("welcome",identityContext()); return json({ok:true}); }
    if (inbound !== "1") { await send("Reply 1 to confirm or 2 to cancel."); return json({ok:true}); }
    await sendButtons(`${consentNotice}\n\n1. Agree and continue\n2. Decline`,[{id:"1",title:"Agree and continue"},{id:"2",title:"Decline"}],"Your choice is recorded with the clinic");
    await update("consent",context);return json({ok:true});
  }
  if (state === "consent") {
    if(inbound==="2"){
      await db.rpc("record_whatsapp_booking_consent",{p_organization_id:message.organization_id,p_conversation_id:message.conversation_id,p_session_id:session.id,p_source_message_id:message.id,p_channel_identity:message.contact_address,p_notice_version:"whatsapp-booking-v1",p_notice_text:consentNotice,p_action:"declined"});
      await send("Consent declined. No booking was created. Reply MENU whenever you want to start again.");await update("welcome",identityContext());return json({ok:true});
    }
    if(inbound!=="1"){await send("Reply 1 to agree and continue or 2 to decline.");return json({ok:true});}
    const {data:consentId,error:consentError}=await db.rpc("record_whatsapp_booking_consent",{p_organization_id:message.organization_id,p_conversation_id:message.conversation_id,p_session_id:session.id,p_source_message_id:message.id,p_channel_identity:message.contact_address,p_notice_version:"whatsapp-booking-v1",p_notice_text:consentNotice,p_action:"accepted"});
    if(consentError||!consentId){await send("We could not record consent safely. A clinic team member will assist you.");return json({ok:false,error:consentError?.message});}
    context.consent_evidence_id=consentId;
    context.consent_source_message_id=message.id;
    const { data: paymentPolicy } = await db.from("provider_location_services")
      .select("allowed_payment_modes,price_paise,deposit_paise")
      .eq("organization_id",message.organization_id)
      .eq("service_id",context.service.id)
      .eq("active",true)
      .in("assignment_id",(await db.from("provider_location_assignments").select("id").eq("organization_id",message.organization_id).eq("location_id",context.location.id).eq("resource_id",context.resource.id).eq("active",true)).data?.map((row:any)=>row.id)??[])
      .limit(1).maybeSingle();
    const paymentModes=[...new Set((paymentPolicy?.allowed_payment_modes??["pay_at_location"]).filter((mode:string)=>supportedPaymentModes.includes(mode as any)))];
    context.payment_modes=paymentModes.length?paymentModes:["pay_at_location"];
    const fullFee=Number(paymentPolicy?.price_paise??context.service?.price_paise??0);
    const deposit=Number(paymentPolicy?.deposit_paise??0);
    const providerName=String(context.resource?.name??"Your doctor");
    const paymentDetail=(mode:string)=>mode==="pay_at_location"?`${paymentModeLabel(mode)} — ${inr(fullFee)} after visit`:mode==="deposit_online"?`${paymentModeLabel(mode)} — ${inr(deposit)} online`:`${paymentModeLabel(mode)} — ${inr(fullFee)} online`;
    await sendButtons(`${providerName}'s consultation fee: ${inr(fullFee)}.\n\nChoose payment method:\n${context.payment_modes.map((mode:string,index:number)=>`${index+1}. ${paymentDetail(mode)}`).join("\n")}`,context.payment_modes.map((mode:string,index:number)=>({id:String(index+1),title:paymentModeLabel(mode)})),"Online payments open a secure checkout link");
    await update("payment",context);return json({ok:true,payment_selection:true});
  }
  if(state==="payment"){
    const selected=context.payment_modes?.[choice(inbound)];
    if(!selected){await send("Please reply with a valid payment option number.");return json({ok:true});}
    return await finishBooking(selected);
  }
  await db.from("whatsapp_concierge_dispatches").update({
    status: "processed",
    processed_at: new Date().toISOString(),
    last_error: null,
    updated_at: new Date().toISOString(),
  }).eq("message_id", message.id).eq("status", "pending");
  return json({ ok: true, ignored: true, state });
});
