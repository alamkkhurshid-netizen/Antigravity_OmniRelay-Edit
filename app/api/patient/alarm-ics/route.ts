import { NextResponse } from "next/server";
import {
  NO_STORE_HEADERS,
  createServiceAdminClient,
  escapeIcsText,
  getIstDateKey,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";

const IST_VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Asia/Kolkata",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0530",
  "TZOFFSETTO:+0530",
  "TZNAME:IST",
  "DTSTART:19700101T000000",
  "END:STANDARD",
  "END:VTIMEZONE",
].join("\r\n");

function buildIcsEvent(uid: string, title: string, description: string, hhmm: string): string {
  const [hStr, mStr] = String(hhmm || "08:00").split(":");
  const parsedH = Number(hStr);
  const parsedM = Number(mStr);
  const hh = String(Math.min(23, Math.max(0, Number.isFinite(parsedH) ? parsedH : 8))).padStart(2, "0");
  const mm = String(Math.min(59, Math.max(0, Number.isFinite(parsedM) ? parsedM : 0))).padStart(2, "0");

  const istDate = getIstDateKey().replace(/-/g, "");
  const dtStart = `${istDate}T${hh}${mm}00`;
  const stamp = `${istDate}T000000Z`;
  const safeSummary = escapeIcsText(title).slice(0, 140);
  const safeDescription = escapeIcsText(description).slice(0, 300);

  return [
    "BEGIN:VEVENT",
    `UID:${uid.replace(/[^a-zA-Z0-9._-]/g, "")}@synthycon.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
    "DURATION:PT5M",
    "RRULE:FREQ=DAILY;COUNT=30",
    `SUMMARY:${safeSummary}`,
    `DESCRIPTION:${safeDescription}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT0M",
    `DESCRIPTION:${safeSummary}`,
    "END:VALARM",
    "END:VEVENT",
  ].join("\r\n");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const demo = url.searchParams.get("demo") === "1";

  const events: string[] = [];

  if (demo) {
    events.push(
      buildIcsEvent("demo-wakeup", "Synthycon Early Wake-Up Mission", "Open Care Pass to log your morning streak", "06:00"),
      buildIcsEvent("demo-med-1", "Metformin 500mg (After Dinner)", "1 tablet after dinner", "20:30")
    );
  } else {
    const admin = createServiceAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
    }
    const session = await verifyPatientPortalSession(request, admin, new Set(["records", "all"]));
    if (!session) {
      return NextResponse.json({ error: "Unauthorized session." }, { status: 401, headers: NO_STORE_HEADERS });
    }
    if (session.forbiddenScope) {
      return NextResponse.json({ error: "Forbidden scope." }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const { e164: phoneE164 } = normalizeCanonicalPhone(session.patient.phone);
    if (phoneE164) {
      const { data: account } = await admin
        .from("patient_accounts")
        .select("id")
        .eq("phone_e164", phoneE164)
        .maybeSingle();

      if (account) {
        const [remRes, habitRes] = await Promise.all([
          admin
            .from("medicine_reminders")
            .select("id, medicine_name, dosage, schedule_times")
            .eq("account_id", account.id)
            .eq("active", true),
          admin
            .from("patient_habit_logs")
            .select("alarm_time, alarm_enabled")
            .eq("account_id", account.id)
            .order("log_date", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        if (habitRes.data?.alarm_enabled && habitRes.data?.alarm_time) {
          events.push(
            buildIcsEvent(
              `wakeup-${account.id}`,
              "Synthycon Wake-Up Mission",
              "Complete your wake-up mission in Synthycon Care Pass",
              String(habitRes.data.alarm_time)
            )
          );
        }

        for (const rem of remRes.data ?? []) {
          const times = Array.isArray(rem.schedule_times) ? rem.schedule_times : ["08:00"];
          times.forEach((t: unknown, idx: number) => {
            events.push(
              buildIcsEvent(
                `med-${rem.id}-${idx}`,
                "Synthycon Care Reminder",
                "Open your Synthycon Care Pass to view medication details securely.",
                String(t)
              )
            );
          });
        }
      }
    }
  }

  if (events.length === 0) {
    events.push(
      buildIcsEvent("default-wakeup", "Synthycon Care Morning Check-In", "Track your daily health habits", "07:00")
    );
  }

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Synthycon//Care Pass Alarms//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    IST_VTIMEZONE,
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="synthycon-care-alarms.ics"',
      ...NO_STORE_HEADERS,
    },
  });
}
