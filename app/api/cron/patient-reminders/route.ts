import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";

export const dynamic = "force-dynamic";

function currentIstTimeParts() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

function isTimeInCurrentHour(hhmm: string, currentHour: number): boolean {
  const [hStr] = String(hhmm || "").split(":");
  const h = Number(hStr);
  return Number.isFinite(h) && h === currentHour;
}

async function sendWhatsAppText(toPhone: string, text: string): Promise<boolean> {
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const token = process.env.WHATSAPP_SYSTEM_TOKEN;
  if (!phoneId || !token) return false;
  const digits = toPhone.replace(/\D/g, "");
  if (digits.length < 10) return false;
  try {
    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: digits,
        type: "text",
        text: { body: text },
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(auth, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const ist = currentIstTimeParts();

  const [remRes, habitRes] = await Promise.all([
    admin
      .from("medicine_reminders")
      .select("id, account_id, medicine_name, dosage, schedule_times, channel")
      .eq("active", true)
      .limit(200),
    admin
      .from("patient_habit_logs")
      .select("account_id, alarm_time, alarm_enabled, mission_completed")
      .eq("log_date", ist.date)
      .eq("alarm_enabled", true)
      .eq("mission_completed", false)
      .limit(200),
  ]);

  const reminders = remRes.data ?? [];
  const dueReminders = reminders.filter((r) =>
    Array.isArray(r.schedule_times) &&
    r.schedule_times.some((t: unknown) => isTimeInCurrentHour(String(t), ist.hour))
  );

  const dueAlarms = (habitRes.data ?? []).filter((h) =>
    isTimeInCurrentHour(String(h.alarm_time || ""), ist.hour)
  );

  const accountIds = Array.from(
    new Set([
      ...dueReminders.map((r) => String(r.account_id)),
      ...dueAlarms.map((a) => String(a.account_id)),
    ])
  );

  let sentCount = 0;
  if (accountIds.length > 0) {
    const [accRes, consentRes] = await Promise.all([
      admin.from("patient_accounts").select("id, phone_e164, full_name").in("id", accountIds),
      admin.from("patient_consents").select("account_id, whatsapp_reminders").in("account_id", accountIds),
    ]);
    const accMap = new Map((accRes.data ?? []).map((a) => [String(a.id), a]));
    const consentMap = new Map((consentRes.data ?? []).map((c) => [String(c.account_id), c.whatsapp_reminders]));

    for (const rem of dueReminders) {
      const acc = accMap.get(String(rem.account_id));
      const allowed = consentMap.get(String(rem.account_id)) ?? true;
      if (acc?.phone_e164 && allowed && (rem.channel === "whatsapp" || rem.channel === "both")) {
        const ok = await sendWhatsAppText(
          String(acc.phone_e164),
          `Synthycon Care Reminder: Time for ${rem.medicine_name}${rem.dosage ? ` (${rem.dosage})` : ""}. Stay healthy!`
        );
        if (ok) sentCount += 1;
      }
    }

    for (const alarm of dueAlarms) {
      const acc = accMap.get(String(alarm.account_id));
      const allowed = consentMap.get(String(alarm.account_id)) ?? true;
      if (acc?.phone_e164 && allowed) {
        const ok = await sendWhatsAppText(
          String(acc.phone_e164),
          `Good morning ${acc.full_name || ""}! Open your Synthycon Care Pass to complete today's wake-up mission and keep your streak going.`
        );
        if (ok) sentCount += 1;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    ist_hour: ist.hour,
    due_medicine_reminders: dueReminders.length,
    due_wake_alarms: dueAlarms.length,
    whatsapp_dispatched: sentCount,
  });
}
