import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isWorkerPaused, recordWorkerPauseAudit } from "@/lib/runtime-controls";
import {
  buildDailyRosterData,
  formatKolkataDate,
  generateDailyRosterCsv,
  generateRosterEmailHtml,
  shouldSendDoctorOnboardingNudge,
} from "@/lib/daily-roster";
import { queueDoctorWhatsAppMessage } from "@/lib/network/doctor-whatsapp";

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

export async function GET(request: Request) {
  const pauseCheck = await isWorkerPaused("roster_dispatch");
  if (pauseCheck.paused) {
    await recordWorkerPauseAudit("roster_dispatch", { controlKey: "roster_dispatch", message: pauseCheck.reason ?? "doctor-shift-alerts-cron" });
    return NextResponse.json({ skipped: true, reason: pauseCheck.reason });
  }

  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  const todayIST = formatKolkataDate(now);
  // Compute weekday (0=Sun..6=Sat) in Asia/Kolkata
  const istNoon = new Date(`${todayIST}T12:00:00+05:30`);
  const todayWeekday = istNoon.getUTCDay();

  const dayStart = new Date(`${todayIST}T00:00:00+05:30`).toISOString();
  const dayEnd = new Date(new Date(`${todayIST}T00:00:00+05:30`).getTime() + 86400000).toISOString();

  // Only fetch doctors who actually sit on today's weekday
  const { data: todayRules, error: rulesErr } = await admin
    .from("availability_rules")
    .select("organization_id, resource_id, start_time, end_time")
    .eq("weekday", todayWeekday)
    .eq("active", true)
    .order("start_time", { ascending: true });

  if (rulesErr) {
    return NextResponse.json({ error: rulesErr.message }, { status: 500 });
  }

  const rulesByOrg = new Map<string, Map<string, Array<{ start_time: string; end_time: string }>>>();
  for (const r of todayRules ?? []) {
    const orgId = String(r.organization_id);
    const resId = String(r.resource_id);
    if (!rulesByOrg.has(orgId)) rulesByOrg.set(orgId, new Map());
    const resMap = rulesByOrg.get(orgId)!;
    if (!resMap.has(resId)) resMap.set(resId, []);
    resMap.get(resId)!.push({ start_time: String(r.start_time), end_time: String(r.end_time) });
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://omnirelay-main.vercel.app").replace(/\/+$/, "");
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.NOTIFICATION_FROM_EMAIL || "Synthycon <notifications@omnirelay.in>";
  let sentCount = 0;

  for (const [orgId, resMap] of rulesByOrg.entries()) {
    const resourceIds = Array.from(resMap.keys());
    const [
      { data: org },
      { data: appointments },
      { data: resources },
      { data: locations },
      { data: queueEntries },
      { data: providerProfiles },
      { data: netLinks },
      { data: exceptions },
      { data: approvedSummaryTpl },
    ] = await Promise.all([
      admin.from("organizations").select("id, name, cln_code").eq("id", orgId).maybeSingle(),
      admin
        .from("appointments")
        .select(
          "id,patient_id,resource_id,location_id,service_id,customer_name,customer_phone,customer_email,starts_at,ends_at,status,source,notes,payment_status,follow_up_at,follow_up_note,resource:booking_resources(name),location:business_locations(name),service:organization_services(name,duration_minutes),payment:booking_payments(payment_mode,amount_paise,status)"
        )
        .eq("organization_id", orgId)
        .in("resource_id", resourceIds)
        .gte("starts_at", dayStart)
        .lt("starts_at", dayEnd),
      admin.from("booking_resources").select("id,name,resource_type,location_id,timezone").eq("organization_id", orgId).in("id", resourceIds).eq("active", true),
      admin.from("business_locations").select("id,name,location_type,address,phone").eq("organization_id", orgId),
      admin.from("appointment_queue_entries").select("appointment_id,resource_id,location_id,queue_date,token_number,queue_status").eq("organization_id", orgId).eq("queue_date", todayIST),
      admin.from("provider_profiles").select("resource_id,contact_email,contact_phone,specialization").eq("organization_id", orgId).in("resource_id", resourceIds),
      admin.from("doctor_clinic_links").select("resource_id, doctor:network_doctors(doc_code, claim_status, last_active_at, phone_e164, email)").eq("organization_id", orgId).eq("status", "active").in("resource_id", resourceIds),
      admin.from("schedule_exceptions").select("resource_id").eq("organization_id", orgId).eq("status", "active").lte("starts_at", dayStart).gte("ends_at", dayEnd),
      admin.from("channel_message_templates").select("id").eq("organization_id", orgId).eq("channel", "whatsapp").eq("event_type", "doctor_daily_roster_summary").eq("status", "approved").limit(1).maybeSingle(),
    ]);

    if (!org) continue;
    const onLeaveSet = new Set((exceptions ?? []).map((e) => String(e.resource_id ?? "")));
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
      date: todayIST,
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
      if (waPhone) {
        const docLine = netDoc?.docCode ? `Doctor ID: ${netDoc.docCode}` : "";
        const fallbackText = `Hello Dr. ${doc.doctorName}, Sir\n\nYour upcoming schedule at ${org.name}:\n\nShift: ${todayIST}, ${firstShift} · ${doc.chamberName}\nTotal appointments: ${doc.totalBookings}${docLine ? `\n${docLine}` : ""}${nudgeUrl ? `\nSync all clinics on Synthycon: ${nudgeUrl}` : ""}`;

        if (approvedSummaryTpl?.id) {
          await queueDoctorWhatsAppMessage({
            admin,
            organizationId: orgId,
            doctorName: doc.doctorName,
            doctorPhone: waPhone,
            eventType: "doctor_daily_roster_summary",
            bodyParams: [
              doc.doctorName,
              todayIST,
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
          // Reuse existing omnirelay_doctor_queue template (4 variables)
          const countWithDoc = `${doc.totalBookings}${docLine ? ` | ${docLine}` : ""}${nudgeUrl ? ` | Open App: ${nudgeUrl}` : ""}`;
          await queueDoctorWhatsAppMessage({
            admin,
            organizationId: orgId,
            doctorName: doc.doctorName,
            doctorPhone: waPhone,
            eventType: "doctor_queue" as any,
            bodyParams: [
              doc.doctorName,
              org.name,
              `${todayIST}, ${firstShift} · ${doc.chamberName}`,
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
            attachments: [{ filename: `shift-roster-${docSlug}-${todayIST}.csv`, content: Buffer.from(csvAttachment, "utf-8").toString("base64") }],
          }),
        }).catch(() => null);
      }
    }
  }

  return NextResponse.json({ ok: true, date: todayIST, weekday: todayWeekday, doctors_notified: sentCount });
}
