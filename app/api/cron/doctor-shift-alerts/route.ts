import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isWorkerPaused, recordWorkerPauseAudit } from "@/lib/runtime-controls";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import {
  buildDailyRosterData,
  generateDailyRosterCsv,
  generateRosterEmailHtml,
  shouldSendDoctorOnboardingNudge,
} from "@/lib/daily-roster";
import { queueDoctorWhatsAppMessage } from "@/lib/network/doctor-whatsapp";
import { stripDoctorHonorific } from "@/lib/format-doctor-name";

export const dynamic = "force-dynamic";

function formatTime12h(time24: string) {
  const [hhStr, mmStr] = String(time24 || "09:00").split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr || 0);
  if (!Number.isFinite(hh)) return time24;
  const suffix = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 || 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
}

function getLocalClock(now: Date, timeZone: string) {
  const tz = timeZone || "Asia/Kolkata";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const localDate = `${get("year")}-${get("month")}-${get("day")}`;
    const localHour = Number(get("hour"));
    const weekdayNoon = new Date(`${localDate}T12:00:00Z`);
    const localWeekday = weekdayNoon.getUTCDay();
    return { tz, localDate, localHour, localWeekday };
  } catch {
    return getLocalClock(now, "Asia/Kolkata");
  }
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authToken = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(authToken, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const pauseCheck = await isWorkerPaused("roster_dispatch");
  if (pauseCheck.paused) {
    await recordWorkerPauseAudit("roster_dispatch", {
      controlKey: "roster_dispatch",
      message: pauseCheck.reason ?? "doctor-shift-alerts-cron",
    });
    return NextResponse.json({ skipped: true, reason: pauseCheck.reason });
  }

  const url = new URL(request.url);
  const tzFilter = url.searchParams.get("tz_filter") === "1";

  const admin = createAdminClient();
  const now = new Date();

  const { data: orgs, error: orgErr } = await admin
    .from("organizations")
    .select("id, name, cln_code, extra");

  if (orgErr) {
    return NextResponse.json({ error: orgErr.message }, { status: 500 });
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com").replace(/\/+$/, "");
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.NOTIFICATION_FROM_EMAIL || "Synthycon <notifications@omnirelay.in>";
  let sentCount = 0;
  let orgsChecked = 0;

  for (const org of orgs ?? []) {
    const extra = (org.extra ?? {}) as Record<string, unknown>;
    const orgTz = typeof extra.timezone === "string" && extra.timezone.trim() ? extra.timezone.trim() : "Asia/Kolkata";
    const { localDate, localHour, localWeekday } = getLocalClock(now, orgTz);

    // When invoked with ?tz_filter=1 (every 30 mins), only notify clinics where local clock is 08:xx AM
    if (tzFilter && localHour !== 8) {
      continue;
    }
    orgsChecked += 1;

    // Fetch doctors sitting on today's local weekday at this clinic
    const { data: todayRules } = await admin
      .from("availability_rules")
      .select("resource_id, start_time, end_time")
      .eq("organization_id", org.id)
      .eq("weekday", localWeekday)
      .eq("active", true)
      .order("start_time", { ascending: true });

    if (!todayRules || todayRules.length === 0) continue;

    const resMap = new Map<string, Array<{ start_time: string; end_time: string }>>();
    for (const r of todayRules) {
      const resId = String(r.resource_id);
      if (!resMap.has(resId)) resMap.set(resId, []);
      resMap.get(resId)!.push({ start_time: String(r.start_time), end_time: String(r.end_time) });
    }
    const resourceIds = Array.from(resMap.keys());

    // Broad UTC window (+/-14h) then filter by localDate in orgTz so any global timezone works accurately
    const windowStart = new Date(new Date(`${localDate}T00:00:00Z`).getTime() - 14 * 3600 * 1000).toISOString();
    const windowEnd = new Date(new Date(`${localDate}T23:59:59Z`).getTime() + 14 * 3600 * 1000).toISOString();
    const recent12hIso = new Date(now.getTime() - 12 * 3600 * 1000).toISOString();

    const [
      { data: rawAppointments },
      { data: resources },
      { data: locations },
      { data: queueEntries },
      { data: providerProfiles },
      { data: netLinks },
      { data: exceptions },
      { data: approvedSummaryTpl },
      { data: alreadySentMsgs },
    ] = await Promise.all([
      admin
        .from("appointments")
        .select(
          "id,patient_id,resource_id,location_id,service_id,customer_name,customer_phone,customer_email,starts_at,ends_at,status,source,notes,payment_status,follow_up_at,follow_up_note,resource:booking_resources(name),location:business_locations(name),service:organization_services(name,duration_minutes),payment:booking_payments(payment_mode,amount_paise,status)"
        )
        .eq("organization_id", org.id)
        .in("resource_id", resourceIds)
        .gte("starts_at", windowStart)
        .lte("starts_at", windowEnd),
      admin.from("booking_resources").select("id,name,resource_type,location_id,timezone").eq("organization_id", org.id).in("id", resourceIds).eq("active", true),
      admin.from("business_locations").select("id,name,location_type,address,phone").eq("organization_id", org.id),
      admin.from("appointment_queue_entries").select("appointment_id,resource_id,location_id,queue_date,token_number,queue_status").eq("organization_id", org.id).eq("queue_date", localDate),
      admin.from("provider_profiles").select("resource_id,contact_email,contact_phone,specialization").eq("organization_id", org.id).in("resource_id", resourceIds),
      admin.from("doctor_clinic_links").select("resource_id, doctor:network_doctors(doc_code, claim_status, last_active_at, phone_e164, email)").eq("organization_id", org.id).eq("status", "active").in("resource_id", resourceIds),
      admin.from("schedule_exceptions").select("resource_id, starts_at, ends_at").eq("organization_id", org.id).eq("status", "active").lte("starts_at", now.toISOString()).gte("ends_at", now.toISOString()),
      admin.from("channel_message_templates").select("id").eq("organization_id", org.id).eq("channel", "whatsapp").eq("event_type", "doctor_daily_roster_summary").eq("status", "approved").limit(1).maybeSingle(),
      admin.from("messages").select("contact_address, status").eq("organization_id", org.id).eq("direction", "outgoing").gte("created_at", recent12hIso),
    ]);

    const appointments = (rawAppointments ?? []).filter((a) => {
      const apptDate = new Intl.DateTimeFormat("en-CA", { timeZone: orgTz }).format(new Date(a.starts_at));
      return apptDate === localDate;
    });

    const onLeaveSet = new Set((exceptions ?? []).map((e) => String(e.resource_id ?? "")));
    const alreadySentPhones = new Set(
      (alreadySentMsgs ?? [])
        .filter((m: any) => m?.status?.source === "doctor_shift_alert_8am")
        .map((m: any) => String(m.contact_address ?? "").replace(/\D/g, "").slice(-10))
        .filter(Boolean)
    );

    const netByResource = new Map<string, { docCode: string; claimStatus?: string; lastActiveAt?: string | null; phoneE164?: string | null; email?: string | null }>();
    for (const l of (netLinks ?? []) as any[]) {
      const docObj = Array.isArray(l.doctor) ? l.doctor[0] : l.doctor;
      if (l.resource_id && docObj?.doc_code) {
        netByResource.set(String(l.resource_id), {
          docCode: String(docObj.doc_code),
          claimStatus: String(docObj.claim_status ?? "claimed"),
          lastActiveAt: docObj.last_active_at ? String(docObj.last_active_at) : null,
          phoneE164: docObj.phone_e164 ? String(docObj.phone_e164) : null,
          email: docObj.email ? String(docObj.email) : null,
        });
      }
    }

    const rosterData = buildDailyRosterData({
      organizationName: org.name || "Synthycon Clinic",
      date: localDate,
      appointments: (appointments as any) || [],
      resources: resources || [],
      locations: locations || [],
      queueEntries: queueEntries || [],
      providerProfiles: providerProfiles || [],
    });

    for (const doc of rosterData.doctorSummaries) {
      if (onLeaveSet.has(doc.resourceId)) continue;
      const shiftList = resMap.get(doc.resourceId) ?? [];
      const firstShift = shiftList[0] ? `${formatTime12h(shiftList[0].start_time)} - ${formatTime12h(shiftList[0].end_time)}` : "Today";
      const netDoc = netByResource.get(doc.resourceId);
      const sendNudge = shouldSendDoctorOnboardingNudge(netDoc?.claimStatus, netDoc?.lastActiveAt);
      const nudgeUrl = netDoc?.docCode && sendNudge ? `${appUrl}/onboarding?doc=${encodeURIComponent(netDoc.docCode)}` : "";

      const waPhone = netDoc?.phoneE164 || doc.contactPhone;
      const last10 = String(waPhone ?? "").replace(/\D/g, "").slice(-10);
      if (last10 && alreadySentPhones.has(last10)) continue;

      if (waPhone) {
        const cleanDocName = stripDoctorHonorific(doc.doctorName);
        const docLine = netDoc?.docCode ? `Doctor ID: ${netDoc.docCode}` : "";
        const fallbackText = `Hello Dr. ${cleanDocName},\n\nYour upcoming schedule at ${org.name}:\n\nShift: ${localDate}, ${firstShift} · ${doc.chamberName}\nTotal appointments: ${doc.totalBookings}${docLine ? `\n${docLine}` : ""}${nudgeUrl ? `\nSync all clinics on Synthycon: ${nudgeUrl}` : ""}`;

        if (approvedSummaryTpl?.id) {
          await queueDoctorWhatsAppMessage({
            admin,
            organizationId: org.id,
            doctorName: cleanDocName,
            doctorPhone: waPhone,
            eventType: "doctor_daily_roster_summary",
            bodyParams: [
              cleanDocName,
              localDate,
              org.name,
              String(doc.totalBookings),
              String(doc.confirmedCount),
              netDoc?.docCode || "N/A",
              nudgeUrl || "Active on Synthycon App",
            ],
            fallbackText,
            source: "doctor_shift_alert_8am",
          });
        } else {
          const countWithDoc = `${doc.totalBookings}${docLine ? ` | ${docLine}` : ""}${nudgeUrl ? ` | Open App: ${nudgeUrl}` : ""}`;
          await queueDoctorWhatsAppMessage({
            admin,
            organizationId: org.id,
            doctorName: cleanDocName,
            doctorPhone: waPhone,
            eventType: "doctor_queue" as any,
            bodyParams: [
              cleanDocName,
              org.name,
              `${localDate}, ${firstShift} · ${doc.chamberName}`,
              countWithDoc,
            ],
            fallbackText,
            source: "doctor_shift_alert_8am",
          });
        }
        sentCount += 1;
      }

      const emailTo = doc.contactEmail || netDoc?.email;
      if (apiKey && emailTo && emailTo.includes("@")) {
        const { subject, html } = generateRosterEmailHtml(
          rosterData,
          doc.resourceId,
          netDoc ? { docCode: netDoc.docCode, claimStatus: netDoc.claimStatus, lastActiveAt: netDoc.lastActiveAt, appUrl } : undefined
        );
        const csvAttachment = generateDailyRosterCsv(rosterData, doc.resourceId);
        const docSlug = doc.doctorName.toLowerCase().replace(/[^a-z0-9_-]/g, "-");
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: fromEmail,
            to: [emailTo],
            subject,
            html,
            attachments: [{ filename: `shift-roster-${docSlug}-${localDate}.csv`, content: Buffer.from(csvAttachment, "utf-8").toString("base64") }],
          }),
        }).catch(() => null);
      }
    }
  }

  return NextResponse.json({ ok: true, tz_filter: tzFilter, orgs_checked: orgsChecked, doctors_notified: sentCount });
}
