import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";

const COOKIE_NAME = "omnirelay_patient_session";

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

function readSessionToken(request: Request): string {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${COOKIE_NAME}=`));
  return match ? decodeURIComponent(match.slice(COOKIE_NAME.length + 1)) : "";
}

function buildIcsEvent(uid: string, title: string, description: string, hhmm: string): string {
  const [hStr, mStr] = String(hhmm || "08:00").split(":");
  const hh = String(Math.min(23, Math.max(0, Number(hStr) || 8))).padStart(2, "0");
  const mm = String(Math.min(59, Math.max(0, Number(mStr) || 0))).padStart(2, "0");

  const now = new Date();
  const y = now.getUTCFullYear();
  const mo = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const dtStart = `${y}${mo}${d}T${hh}${mm}00`;
  const stamp = `${y}${mo}${d}T000000Z`;

  return [
    "BEGIN:VEVENT",
    `UID:${uid}@synthycon.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
    "DURATION:PT5M",
    "RRULE:FREQ=DAILY;COUNT=30",
    `SUMMARY:${title.replace(/[\r\n]/g, " ")}`,
    `DESCRIPTION:${description.replace(/[\r\n]/g, " ")}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT0M",
    `DESCRIPTION:${title.replace(/[\r\n]/g, " ")}`,
    "END:VALARM",
    "END:VEVENT",
  ].join("\r\n");
}

export async function GET(request: Request) {
  const token = readSessionToken(request);
  const url = new URL(request.url);
  const demo = url.searchParams.get("demo") === "1";

  const events: string[] = [];

  if (demo || !/^[a-f0-9]{64}$/.test(token)) {
    events.push(
      buildIcsEvent("demo-wakeup", "Synthycon Early Wake-Up Mission", "Open Care Pass to log your morning streak", "06:00"),
      buildIcsEvent("demo-med-1", "Metformin 500mg (After Dinner)", "1 tablet after dinner", "20:30")
    );
  } else {
    const admin = adminClient();
    if (admin) {
      const { data: portalData } = await admin.rpc("get_patient_portal", { p_token: token });
      const rawPhone = String(
        (portalData?.patient as Record<string, unknown> | undefined)?.phone ??
          (portalData?.patient as Record<string, unknown> | undefined)?.customer_phone ??
          ""
      ).replace(/\D/g, "");
      const phoneE164 = rawPhone.length === 10 ? `+91${rawPhone}` : rawPhone.length >= 11 ? `+${rawPhone}` : "";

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
                  `Take ${rem.medicine_name}`,
                  String(rem.dosage || "As prescribed by your doctor"),
                  String(t)
                )
              );
            });
          }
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
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="synthycon-care-alarms.ics"',
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
